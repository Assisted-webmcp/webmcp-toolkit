// Static checks of tool definitions against rules/RULES.md.
// Only rules that can be judged from the definition alone are checked.
// Rules about what a tool does at run time (REQ-4, 7, 8, 9, 13, 17, 23) are not.
// Each problem: { rule, level: "error" | "warn", message }.

const RISKS = ["read-only", "reversible", "consequential"];
const NAME = /^[a-z][a-z0-9_]{2,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SENSITIVE = /(password|passcode|card|cvv|cvc|iban|ssn|health|diagnos|medical)/i;
// "cardinal", "discard" and similar are fine; look for whole words in names.
const SENSITIVE_WORD = (key) => key.split(/[^A-Za-z0-9]+|(?<=[a-z])(?=[A-Z])/).some((w) => SENSITIVE.test(w) && !/^(cardinal|discard|cardio)/i.test(w));

export function checkDefinition(def) {
  const out = [];
  const add = (rule, message, level = "error") => out.push({ rule, level, message });

  if (!def || typeof def !== "object" || Array.isArray(def)) return [{ rule: "format", level: "error", message: "Definition must be a JSON object" }];

  if (typeof def.name !== "string" || !NAME.test(def.name)) add("format", "name must be snake_case, 3 to 64 characters");

  // REQ-2
  if (!RISKS.includes(def.risk)) add("REQ-2", `risk must be one of: ${RISKS.join(", ")}`);

  // REQ-10
  if (typeof def.description !== "string" || def.description.trim().length < 40) add("REQ-10", "description must say what the tool does, when to use it and what it returns (at least 40 characters)");
  const out10 = def.outputSchema;
  if (!out10 || out10.type !== "object") add("REQ-10", "outputSchema must be an object schema");
  else if (!(Array.isArray(out10.oneOf) && out10.oneOf.some(isErrorShape))) add("REQ-10", "outputSchema must use oneOf and allow {error}");
  if (out10?.type === "object" && !out10.properties && !out10.oneOf?.some((b) => b?.properties && !isErrorShape(b))) add("REQ-10", "outputSchema describes no properties", "warn");

  // REQ-20: money the tool returns
  checkMoney(out10, "output", add);

  // REQ-15
  if (typeof def.specDraft !== "string" || !DATE.test(def.specDraft)) add("REQ-15", "specDraft must be the WebMCP draft date, YYYY-MM-DD");

  // REQ-3
  if (def.risk === "consequential") {
    const c = def.confirmation;
    if (!c || !c.title || !c.message) add("REQ-3", "consequential tools need confirmation with a title and message");
  }

  // REQ-11 (and REQ-18, REQ-12, REQ-22 on the same schema)
  const schema = def.inputSchema;
  if (!schema || schema.type !== "object") add("REQ-11", "inputSchema must be an object schema");
  else {
    if (schema.additionalProperties !== false) add("REQ-11", "inputSchema must set additionalProperties: false");
    checkProps(schema, "input", add);
  }

  // REQ-12
  const props = schema && schema.properties ? Object.keys(schema.properties) : [];
  const limits = def.limits || {};
  if (limits.callsPerMinute === undefined) add("REQ-12", "no limits.callsPerMinute set", "warn");
  if (def.risk === "read-only" && props.some((p) => /^(limit|max_results|page_size)$/.test(p)) && limits.maxResults === undefined) add("REQ-12", "tool takes a result limit but sets no limits.maxResults", "warn");
  if (limits.maxResults !== undefined && limits.maxResults > 20) add("REQ-12", `limits.maxResults is ${limits.maxResults}; 8 to 20 is plenty`, "warn");

  // REQ-19: a hint only; mixed tools usually say "or" in the name
  if (typeof def.name === "string" && /_and_|_or_/.test(def.name)) add("REQ-19", "name suggests one tool does two things; keep one risk level per tool", "warn");

  // Declared rules
  if (!Array.isArray(def.rules) || def.rules.length === 0) add("rules", "list the rules the tool follows");
  else {
    const has = (r) => def.rules.includes(r);
    if (RISKS.includes(def.risk) && !has("REQ-2")) add("rules", "rules should include REQ-2", "warn");
    if (def.risk === "consequential" && !has("REQ-3")) add("rules", "consequential tools should list REQ-3", "warn");
    if (schema && !has("REQ-11")) add("rules", "rules should include REQ-11", "warn");
    for (const r of def.rules) if (!/^REQ-\d+$/.test(r)) add("rules", `"${r}" is not a rule ID like REQ-3`);
  }

  // REQ-4 (static part): the definition must not point at a payment step
  const impl = def.implementation || {};
  if (typeof impl.path === "string" && /\/checkout(\/|$|\?)/.test(impl.path) && impl.method && impl.method !== "GET") add("REQ-4", `implementation calls ${impl.method} ${impl.path}; agents never place the order`);

  return out;
}

// A branch that accepts {error: "..."} and nothing is required beyond it.
function isErrorShape(branch) {
  return branch?.properties?.error?.type === "string" && (branch.required || []).every((k) => k === "error");
}

const MONEY = /(^|_)(price|subtotal|total|amount|cost|fee|taxes|refund|balance|shipping_estimate)$/;
const typesOf = (p) => (p.oneOf ? p.oneOf.flatMap(typesOf) : [p.type]);

// Returned amounts are whole minor units.
function checkMoney(schema, path, add) {
  if (!schema || typeof schema !== "object") return;
  for (const branch of schema.oneOf || []) checkMoney(branch, path, add);
  if (schema.items) checkMoney(schema.items, `${path}[]`, add);
  for (const [key, p] of Object.entries(schema.properties || {})) {
    if (MONEY.test(key) && typesOf(p).some((t) => !["integer", "null", "object", "array"].includes(t))) add("REQ-20", `${path}.${key} should be an integer in the currency's minor unit`, "warn");
    checkMoney(p, `${path}.${key}`, add);
  }
}

function checkProps(schema, path, add) {
  for (const [key, p] of Object.entries(schema.properties || {})) {
    const where = `${path}.${key}`;
    if (SENSITIVE_WORD(key)) add("REQ-18", `${where}: tools must not take passwords, card numbers or health data`);
    if (!p || typeof p !== "object") continue;
    if (!p.type && !p.enum) add("REQ-11", `${where} has no type`);
    if (p.type === "string" && !p.enum && p.maxLength === undefined && !p.pattern && !p.format) add("REQ-11", `${where} is free text with no maxLength, pattern or format`, "warn");
    if ((p.type === "integer" || p.type === "number") && (p.minimum === undefined || p.maximum === undefined) && !p.enum) add("REQ-11", `${where} should set minimum and maximum`, "warn");
    if (p.type === "array" && p.maxItems === undefined) add("REQ-11", `${where} should set maxItems`, "warn");
    if (/(^|_)date$|_on$|^date_/.test(key) && p.type === "string" && p.format !== "date" && !p.pattern) add("REQ-22", `${where} looks like a date; use format "date" (YYYY-MM-DD)`, "warn");
    if (p.type === "object") {
      if (p.properties && p.additionalProperties !== false) add("REQ-11", `${where} should set additionalProperties: false`, "warn");
      checkProps(p, where, add);
    }
  }
}
