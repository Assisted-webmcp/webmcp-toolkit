// Checks each examples/*/expected.json against the task ids and the demo's tools.
import fs from "node:fs";

const tasks = fs.readdirSync("definitions/tasks").map((f) => f.replace(/\.json$/, ""));
const problems = [];
for (const demo of fs.readdirSync("examples", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  const file = `examples/${demo}/expected.json`;
  if (!fs.existsSync(file)) { problems.push(`${file} is missing`); continue; }
  const e = JSON.parse(fs.readFileSync(file));
  const listed = [...e.mustFind, ...e.mayFind, ...e.mustNotFind];
  for (const id of listed) if (!tasks.includes(id)) problems.push(`${file}: unknown task ${id}`);
  for (const id of tasks) {
    const n = listed.filter((x) => x === id).length;
    if (n !== 1) problems.push(`${file}: task ${id} must be in exactly one of mustFind, mayFind, mustNotFind (found ${n})`);
  }
  for (const t of e.traps) if (!e.mustNotFind.includes(t.looksLike)) problems.push(`${file}: trap ${t.looksLike} must be in mustNotFind`);
  const source = fs.readFileSync(`examples/${demo}/with/webmcp-tools.js`, "utf8");
  const real = [...source.matchAll(/^      name: "(\w+)",$/gm)].map((m) => m[1]).sort();
  const claimed = [...e.versions.with.exposedTools].sort();
  if (real.join() !== claimed.join()) problems.push(`${file}: exposedTools differ from the demo's tools: ${real.join(", ")}`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log("Expected-result files are consistent.");
