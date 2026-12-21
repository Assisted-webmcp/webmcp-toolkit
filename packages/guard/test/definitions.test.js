// Every definition's outputSchema carries the same failure shapes as src/output.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { validate } from "../src/validate.js";
import { ERROR_SCHEMA, STOPPED_SCHEMA, DECLINED, CANCELLED, errorResult } from "../src/output.js";

const root = new URL("../../../definitions/", import.meta.url);
const all = ["tasks/", "woocommerce/"].flatMap((dir) => readdirSync(new URL(dir, root)).filter((f) => f.endsWith(".json")).map((f) => {
  const d = JSON.parse(readFileSync(new URL(dir + f, root), "utf8"));
  return { file: dir + f, schema: (d.tool || d).outputSchema };
}));

test("all 38 definitions allow each failure through exactly one shape", () => {
  assert.equal(all.length, 38);
  for (const { file, schema } of all) {
    assert.deepEqual(schema?.oneOf.slice(1), [ERROR_SCHEMA, STOPPED_SCHEMA], file);
    for (const result of [errorResult("x"), DECLINED, CANCELLED]) assert.deepEqual(validate(schema, result), [], file);
    assert.notDeepEqual(validate(schema, {}), [], file);
  }
});
