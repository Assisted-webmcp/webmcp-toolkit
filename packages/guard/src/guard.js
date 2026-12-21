// Guard: enforces the WebMCP rules (see rules/RULES.md) around every tool.
//
//   REQ-2  every tool declares a risk level
//   REQ-3  consequential tools pause for confirmation on the page
//   REQ-5  a declined action returns "declined" and never runs
//   REQ-6  every call fires a log event so the page can show what the agent did
//   REQ-10 every tool has a description and an outputSchema that allows {error}
//   REQ-11 strict inputs: schema must set additionalProperties:false, inputs are checked
//   REQ-12 per-session rate limit
//   REQ-14 short, specific errors
//   REQ-24 a tool with `untrusted: true` is registered with untrustedContentHint (see adapter.js)
//   REQ-17 log tool, rule, approval and outcome; inputs pass through `redact`
//
// Not enforceable here: REQ-4 (agents never pay), REQ-7 (own data only), REQ-8, REQ-9, REQ-13.
// Those depend on what the tool's execute() does.

import { validate } from "./validate.js";
import { confirmOnPage } from "./confirm.js";
import { errorResult, DECLINED, CANCELLED } from "./output.js";

export const RISKS = {
  "read-only": "Read-only: allowed",
  reversible: "Reversible: allowed, shown on page",
  consequential: "Consequential: shopper must confirm",
};

// The draft allows 1 to 128 ASCII letters, digits, "_", "-" and "."
const NAME = /^[A-Za-z0-9_.-]{1,128}$/;

/**
 * @param {object} [options]
 * @param {(msg:{title:string, body:string}, opts:{signal?:AbortSignal}) => Promise<boolean>} [options.confirmUI]  Your own prompt. Defaults to the on-page dialog in a browser.
 * @param {number} [options.maxCallsPerMinute=30]  REQ-12. Use 0 for no limit.
 * @param {(input:any, tool:string) => any} [options.redact]  REQ-17. Remove personal data before inputs are logged.
 * @param {(tool:string, text:string) => object|undefined} [options.coerceInput]  Turn non-JSON text into an input object, e.g. plain text into {query}. Return undefined to reject.
 * @param {() => number} [options.now]  Clock, for tests.
 * @param {number} [options.maxLog=200]
 */
export function createGuard(options = {}) {
  const { confirmUI = typeof document !== "undefined" ? confirmOnPage : null, maxCallsPerMinute = 30, redact = (input) => input, coerceInput, now = () => Date.now(), maxLog = 200 } = options;
  const tools = [];
  const log = [];
  const listeners = [];
  let callTimes = [];

  const notify = () => listeners.forEach((fn) => fn(log));

  function registerGuardedTool(tool) {
    const problems = [];
    if (!tool || typeof tool.name !== "string" || !tool.name) problems.push("name is required");
    else if (!NAME.test(tool.name)) problems.push("name must be 1 to 128 letters, digits, _, - or .");
    if (!tool || !RISKS[tool.risk]) problems.push(`risk must be one of: ${Object.keys(RISKS).join(", ")} (REQ-2)`);
    if (!tool || typeof tool.description !== "string" || !tool.description) problems.push("description is required (REQ-10)");
    if (!tool || !tool.outputSchema || tool.outputSchema.type !== "object") problems.push("outputSchema must be an object schema (REQ-10)");
    else if (validate(tool.outputSchema, errorResult("x")).length) problems.push("outputSchema must allow the {error} result (REQ-10)");
    if (!tool || typeof tool.execute !== "function") problems.push("execute must be a function");
    if (!tool || !tool.inputSchema || tool.inputSchema.type !== "object") problems.push("inputSchema must be an object schema (REQ-11)");
    else if (tool.inputSchema.additionalProperties !== false) problems.push("inputSchema must set additionalProperties: false (REQ-11)");
    if (tool && tool.risk === "consequential" && typeof tool.confirmation !== "function") problems.push("consequential tools need a confirmation function (REQ-3)");
    if (tool && tools.some((t) => t.name === tool.name)) problems.push("a tool with this name is already registered");
    if (problems.length) throw new Error(`Cannot register ${tool && tool.name ? `"${tool.name}"` : "tool"}: ${problems.join("; ")}`);
    tools.push(tool);
    return tool;
  }

  /**
   * Run a tool through the rules.
   * @param {string} name
   * @param {any} input  An object, or JSON text.
   * @param {string} [source]  Shown in the log, e.g. "browser agent".
   * @param {{signal?: AbortSignal, requestUserInteraction?: Function}} [client]  What the browser passes with a call.
   * @param {{shapeErrors?: boolean}} [opts]  With shapeErrors, errors come back as results (see output.js) instead of being thrown (for the browser).
   */
  async function run(name, input = {}, source = "unknown", client, opts = {}) {
    const tool = tools.find((t) => t.name === name);
    if (!tool) {
      const e = new Error(`Unknown tool ${name}. Available: ${tools.map((t) => t.name).join(", ")}`);
      if (opts.shapeErrors) return errorResult(e.message);
      throw e;
    }
    const entry = { time: new Date(now()).toISOString(), tool: name, source, rule: RISKS[tool.risk], outcome: "running" };
    const fail = (message) => {
      entry.outcome = "error"; entry.result = errorResult(message); notify();
      if (opts.shapeErrors) return errorResult(message);
      throw new Error(message);
    };
    log.unshift(entry);
    if (log.length > maxLog) log.length = maxLog;

    // Some clients send text instead of an object. Accept JSON text.
    if (typeof input === "string") {
      try { input = JSON.parse(input); } catch {
        const coerced = coerceInput && coerceInput(name, input);
        if (!coerced) { entry.input = null; notify(); return fail(`${name} needs a JSON object as input`); }
        input = coerced;
      }
    }
    if (input == null) input = {};
    entry.input = redact(structuredCloneSafe(input), name);

    // REQ-12
    if (maxCallsPerMinute > 0) {
      const t = now();
      callTimes = callTimes.filter((x) => t - x < 60_000);
      if (callTimes.length >= maxCallsPerMinute) return fail(`Too many calls: limit is ${maxCallsPerMinute} per minute. Wait and try again.`);
      callTimes.push(t);
    }

    // REQ-11
    const problems = validate(tool.inputSchema, input);
    if (problems.length) return fail(problems.join("; "));

    const signal = client?.signal;
    const cancel = () => { entry.outcome = "cancelled"; entry.result = CANCELLED; notify(); return CANCELLED; };
    if (signal?.aborted) return cancel();

    try {
      // REQ-3, REQ-5
      if (tool.risk === "consequential") {
        const msg = tool.confirmation({ input });
        entry.outcome = "waiting for shopper"; notify();
        const ask = confirmUI ? () => confirmUI(msg, { signal }) : null;
        if (!ask) throw new Error("No confirmation prompt available. Pass confirmUI to createGuard().");
        const answer = client && typeof client.requestUserInteraction === "function" ? client.requestUserInteraction(ask) : ask();
        // Don't wait on a prompt for a call that has been cancelled.
        let onAbort;
        const aborted = signal ? new Promise((resolve) => { onAbort = () => resolve(false); signal.addEventListener("abort", onAbort); }) : null;
        const ok = await (aborted ? Promise.race([answer, aborted]) : answer);
        signal?.removeEventListener("abort", onAbort);
        if (signal?.aborted) return cancel();
        entry.approval = ok ? "approved" : "declined"; notify();
        if (!ok) { entry.outcome = "declined"; entry.result = DECLINED; notify(); return DECLINED; }
      }
      const result = await tool.execute(input, { signal });
      entry.outcome = result && result.status === "declined" ? "declined" : "ok";
      entry.result = result; notify();
      return result;
    } catch (e) {
      return fail(e && e.message ? e.message : "The tool failed");
    }
  }

  return {
    registerGuardedTool,
    run,
    get tools() { return tools; },
    get log() { return log; },
    onLog: (fn) => listeners.push(fn),
    notify,
  };
}

function structuredCloneSafe(v) {
  try { return JSON.parse(JSON.stringify(v)); } catch { return null; }
}
