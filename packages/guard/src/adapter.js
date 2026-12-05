// The only file that knows the WebMCP browser API shape.
// WebMCP is a draft, so a spec change should mean editing this file only.
// Targets the draft of 4 December 2026: https://webmachinelearning.github.io/webmcp/

const asToolResult = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj) }] });

export function getModelContext() {
  // The draft defines document.modelContext. Some earlier builds used navigator.
  if (typeof document !== "undefined" && document.modelContext) return document.modelContext;
  if (typeof navigator !== "undefined" && navigator.modelContext) return navigator.modelContext;
  return null;
}

/**
 * Register every guarded tool with the browser, if WebMCP is available.
 * Resolves to the names the browser accepted.
 *
 * @param {object} [options]
 * @param {Promise<any>} [options.ready]  Register after this settles (e.g. data has loaded). The browser
 *   is told to wait for it where it supports waitForToolsUntil().
 */
export function registerWithBrowser(guard, modelContext = getModelContext(), { ready } = {}) {
  if (!modelContext || typeof modelContext.registerTool !== "function") return Promise.resolve([]);

  const register = async () => {
    const results = await Promise.all(guard.tools.map(async (t) => {
      try {
        await modelContext.registerTool({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
          annotations: { readOnlyHint: t.risk === "read-only", consequentialHint: t.risk === "consequential", untrustedContentHint: !!t.untrusted },
          // The second argument carries the cancel signal (and, in some builds, requestUserInteraction).
          execute: async (input, options) => asToolResult(await guard.run(t.name, input, "browser agent", options, { shapeErrors: true })),
        });
        return t.name;
      } catch (e) {
        console.warn("WebMCP registerTool failed for", t.name, e);
        return null;
      }
    }));
    return results.filter(Boolean);
  };

  const done = ready ? Promise.resolve(ready).then(register) : register();
  if (ready && typeof modelContext.waitForToolsUntil === "function") modelContext.waitForToolsUntil(done);
  return done;
}
