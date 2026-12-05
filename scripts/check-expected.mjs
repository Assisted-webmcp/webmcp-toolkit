// Checks each examples/*/expected.json against the task ids and the demo's tools.
import fs from "node:fs";

const tasks = fs.readdirSync("definitions/tasks").map((f) => f.replace(/\.json$/, ""));
const traps = JSON.parse(fs.readFileSync("definitions/traps.json"));
const riskOf = (id) => JSON.parse(fs.readFileSync(`definitions/tasks/${id}.json`)).risk;
const problems = [];
for (const t of traps) if (!tasks.includes(t.looksLike)) problems.push(`traps.json: ${t.id} names unknown task ${t.looksLike}`);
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
  // A tool that fits must be for a task the scan has to find.
  for (const t of e.tools.fit) if (!e.mustFind.includes(t.task)) problems.push(`${file}: tools.fit lists ${t.task}, which is not in mustFind`);
  for (const t of [...e.tools.fit, ...e.tools.doNotFit]) {
    if (!tasks.includes(t.task)) problems.push(`${file}: unknown task ${t.task} in tools`);
    else if (t.risk !== riskOf(t.task)) problems.push(`${file}: ${t.task} risk is ${riskOf(t.task)}, not ${t.risk}`);
  }
  for (const t of e.traps) if (traps.find((x) => x.id === t.id)?.looksLike !== t.looksLike) problems.push(`${file}: trap ${t.id} is not in definitions/traps.json for ${t.looksLike}`);
  for (const t of e.traps) if (!e.mustNotFind.includes(t.looksLike)) problems.push(`${file}: trap ${t.looksLike} must be in mustNotFind`);
  // A demo without a "with" version (the trap site) exposes no tools.
  if (e.versions.with) {
    const source = fs.readFileSync(`examples/${demo}/with/webmcp-tools.js`, "utf8");
    const real = [...source.matchAll(/^      name: "(\w+)",$/gm)].map((m) => m[1]).sort();
    const claimed = [...e.versions.with.exposedTools].sort();
    if (real.join() !== claimed.join()) problems.push(`${file}: exposedTools differ from the demo's tools: ${real.join(", ")}`);
  }
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log("Expected-result files are consistent.");
