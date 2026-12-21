// The only file that knows the WebMCP browser API shape.
// WebMCP is a draft, so a spec change should mean editing this file only.
// Targets the draft of 14 December 2026: https://webmachinelearning.github.io/webmcp/

export const NL_KEY = "naturalLanguageProperties"; // issue 405 may rename this

// Discovery: these two functions are the only places that look for the API.
export function getToolManager() {
  return (typeof window !== "undefined" && window.toolManager) || null;
}

/** Older builds: document.modelContext, and navigator.modelContext before that. */
export function getModelContext() {
  if (typeof document !== "undefined" && document.modelContext) return document.modelContext;
  if (typeof navigator !== "undefined" && navigator.modelContext) return navigator.modelContext;
  return null;
}

function toBrowserTool(guard, t, nested) {
  const annotations = { readOnlyHint: t.risk === "read-only", consequentialHint: t.risk === "consequential", untrustedContentHint: !!t.untrusted };
  // The second argument carries the cancel signal (and, in some builds, requestUserInteraction).
  const run = (input, options) => guard.run(t.name, input, "browser agent", options, { shapeErrors: true });
  const about = { ...(t.title && { title: t.title }), description: t.description, inputSchema: t.inputSchema };

  if (nested) return { name: t.name, execute: run, [NL_KEY]: { ...about, outputSchema: t.outputSchema, annotations } };
  // The older API takes a flat object and expects MCP-style content.
  return { name: t.name, ...about, outputSchema: t.outputSchema, annotations, execute: async (input, options) => ({ content: [{ type: "text", text: JSON.stringify(await run(input, options)) }] }) };
}

/**
 * Register every guarded tool with the browser, if WebMCP is available.
 * Resolves to the names the browser accepted.
 *
 * @param {object} [options]
 * @param {Promise<any>} [options.ready]  Register after this settles (e.g. data has loaded). The browser
 *   is told to wait for it where it supports waitForToolsUntil().
 */
export function registerWithBrowser(guard, target = getToolManager() ?? getModelContext(), { ready } = {}) {
  if (typeof target?.registerTool !== "function") return Promise.resolve([]);
  const nested = target === getToolManager();

  const register = async () => {
    const results = await Promise.all(guard.tools.map(async (t) => {
      try {
        await target.registerTool(toBrowserTool(guard, t, nested));
        return t.name;
      } catch (e) {
        console.warn("WebMCP registerTool failed for", t.name, e);
        return null;
      }
    }));
    return results.filter(Boolean);
  };

  const done = ready ? Promise.resolve(ready).then(register) : register();
  if (ready && typeof target.waitForToolsUntil === "function") target.waitForToolsUntil(done);
  return done;
}
