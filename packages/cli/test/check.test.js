import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDefinition } from "../src/check.js";
import { checkPaths } from "../src/run.js";
import { fileURLToPath } from "node:url";

const good = () => ({
  name: "search_products", risk: "read-only", specDraft: "2026-12-14",
  description: "Search the catalogue by keyword. Use it to find products. Returns up to 10 matches.",
  inputSchema: { type: "object", additionalProperties: false, required: ["query"], properties: { query: { type: "string", maxLength: 80 } } },
  outputSchema: { type: "object", oneOf: [{ type: "object", properties: { total: { type: "integer" }, currency: { type: "string" } }, required: ["total"] }, { type: "object", properties: { error: { type: "string" } }, required: ["error"] }] },
  limits: { callsPerMinute: 30, maxResults: 10 }, rules: ["REQ-2", "REQ-11"],
});
const errs = (d) => checkDefinition(d).filter((p) => p.level === "error");

test("a good definition has no errors", () => assert.deepEqual(errs(good()), []));
test("missing risk is REQ-2", () => { const d = good(); delete d.risk; assert.ok(errs(d).some((p) => p.rule === "REQ-2")); });
test("short description is REQ-10", () => { const d = good(); d.description = "Searches."; assert.ok(errs(d).some((p) => p.rule === "REQ-10")); });
test("additionalProperties must be false", () => { const d = good(); delete d.inputSchema.additionalProperties; assert.ok(errs(d).some((p) => p.rule === "REQ-11")); });
test("consequential needs confirmation", () => { const d = good(); d.risk = "consequential"; assert.ok(errs(d).some((p) => p.rule === "REQ-3")); d.confirmation = { title: "Go?", message: "Sure?" }; assert.ok(!errs(d).some((p) => p.rule === "REQ-3")); });
test("sensitive input names are REQ-18", () => { const d = good(); d.inputSchema.properties.card_number = { type: "string", maxLength: 20 }; assert.ok(errs(d).some((p) => p.rule === "REQ-18")); });
test("order endpoints are REQ-4", () => { const d = good(); d.implementation = { type: "store-api", method: "POST", path: "/wp-json/wc/store/v1/checkout" }; assert.ok(errs(d).some((p) => p.rule === "REQ-4")); });
test("bad specDraft is REQ-15", () => { const d = good(); d.specDraft = "last week"; assert.ok(errs(d).some((p) => p.rule === "REQ-15")); });
test("unbounded free text and numbers warn", () => {
  const d = good(); d.inputSchema.properties.note = { type: "string" }; d.inputSchema.properties.qty = { type: "integer" };
  const w = checkDefinition(d).filter((p) => p.level === "warn");
  assert.equal(w.filter((p) => p.rule === "REQ-11").length, 2);
});
test("non-object input", () => assert.equal(checkDefinition(null)[0].rule, "format"));

test("the repo's WooCommerce definitions pass", () => {
  const dir = fileURLToPath(new URL("../../../definitions/woocommerce", import.meta.url));
  const report = checkPaths([dir]);
  assert.ok(report.files >= 7);
  assert.equal(report.errors, 0, JSON.stringify(report.results.filter((r) => r.problems.some((p) => p.level === "error")), null, 1));
});

test("outputSchema is required and must allow {error} (REQ-10)", () => {
  const has10 = (d) => errs(d).some((p) => p.rule === "REQ-10");
  const missing = good(); delete missing.outputSchema; assert.ok(has10(missing));
  const noError = good(); noError.outputSchema.oneOf.pop(); assert.ok(has10(noError));
});
test("a blank description is an error, however long", () => { const d = good(); d.description = " ".repeat(60); assert.ok(errs(d).some((p) => p.rule === "REQ-10")); });
test("output with no properties is a warning", () => {
  const d = good(); delete d.outputSchema.oneOf[0].properties;
  assert.ok(checkDefinition(d).some((p) => p.rule === "REQ-10" && p.level === "warn"));
});
test("a returned amount that is not an integer is a warning (REQ-20)", () => {
  const d = good(); d.outputSchema.oneOf[0].properties.total = { type: "number" };
  assert.ok(checkDefinition(d).some((p) => p.rule === "REQ-20" && p.level === "warn"));
  assert.ok(!checkDefinition(good()).some((p) => p.rule === "REQ-20"));
});
