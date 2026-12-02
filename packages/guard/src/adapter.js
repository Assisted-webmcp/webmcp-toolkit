// The only file that knows the WebMCP browser API shape.
// WebMCP is a draft, so a spec change should mean editing this file only.
// Targets the draft of 23 November 2026: https://webmachinelearning.github.io/webmcp/

const asToolResult = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj) }] });

export function getModelContext() {
  if (typeof navigator !== "undefined" && navigator.modelContext) return navigator.modelContext;
  if (typeof document !== "undefined" && document.modelContext) return document.modelContext;
  return null;
}

/**
 * Register every guarded tool with the browser, if WebMCP is available.
 * Returns the names that were registered.
 */
export function registerWithBrowser(guard, modelContext = getModelContext()) {
  const registered = [];
  if (!modelContext || typeof modelContext.registerTool !== "function") return registered;
  for (const t of guard.tools) {
    try {
      modelContext.registerTool({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema,
        annotations: { readOnlyHint: t.risk === "read-only" },
        execute: async (input, client) => asToolResult(await guard.run(t.name, input, "browser agent", client, { shapeErrors: true })),
      });
      registered.push(t.name);
    } catch (e) {
      console.warn("WebMCP registerTool failed for", t.name, e);
    }
  }
  return registered;
}
