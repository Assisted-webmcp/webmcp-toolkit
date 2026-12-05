// Builds standard.json from the rules and definitions.
//   node scripts/build-standard.mjs                 write standard.json
//   node scripts/build-standard.mjs --check         fail if standard.json is out of date
//   node scripts/build-standard.mjs --commit <sha>  print the release copy, with the commit
import fs from "node:fs";

const read = (p) => fs.readFileSync(p, "utf8");
const json = (p) => JSON.parse(read(p));
const list = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const fail = (m) => { console.error(m); process.exit(1); };

const meta = json("rules/metadata.json");
const rules = [...read("rules/RULES.md").matchAll(/^\*\*(REQ-\d+)\. (.+?)\.\*\*/gm)]
  .map(([, id, title]) => ({ id, title, ...meta[id] }))
  .sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)));
for (const r of rules) if (!r.severity) fail(`rules/metadata.json has no entry for ${r.id}`);
for (const id of Object.keys(meta)) if (!rules.some((r) => r.id === id)) fail(`${id} is in rules/metadata.json but not in RULES.md`);

const industries = json("definitions/industries.json");
const tasks = list("definitions/tasks").map((f) => json(`definitions/tasks/${f}`));
const known = new Set([...industries.map((i) => i.id), "any"]);
for (const t of tasks) for (const i of t.industries) if (!known.has(i)) fail(`${t.id}: unknown industry ${i}`);
for (const d of fs.readdirSync("examples", { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const { industry } = json(`examples/${d.name}/expected.json`);
  if (!industries.some((i) => i.id === industry)) fail(`${d.name}: unknown industry ${industry}`);
}

const definitions = fs.readdirSync("definitions", { withFileTypes: true })
  .filter((d) => d.isDirectory() && !["_schema", "tasks"].includes(d.name))
  .flatMap((d) => list(`definitions/${d.name}`).map((f) => {
    const x = json(`definitions/${d.name}/${f}`);
    return { platform: x.platform, id: x.name, version: x.version };
  }));

const commit = process.argv.includes("--commit") ? process.argv[process.argv.indexOf("--commit") + 1] : undefined;
const out = JSON.stringify({
  version: read("VERSION").trim(),
  ...(commit ? { commit } : {}),
  rules,
  tasks: tasks.map((t) => ({ id: t.id, version: t.version, risk: t.risk })),
  definitions,
  industries,
  traps: json("definitions/traps.json"),
  schemas: Object.fromEntries(["definition", "task", "expected"].map((n) => [n, `definitions/_schema/${n}.schema.json`])),
}, null, 2) + "\n";

if (commit) process.stdout.write(out);
else if (process.argv.includes("--check")) {
  if (!fs.existsSync("standard.json") || read("standard.json") !== out) fail("standard.json is out of date: run node scripts/build-standard.mjs");
  console.log("standard.json is up to date.");
} else fs.writeFileSync("standard.json", out);
