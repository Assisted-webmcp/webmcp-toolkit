// "What changed" between two releases of the standard, for people deciding whether to upgrade.
//   node scripts/upgrade-notes.mjs standard-v0.3.0            compare with the working tree
//   node scripts/upgrade-notes.mjs standard-v0.3.0 <ref>      compare two releases or commits
import fs from "node:fs";
import { execFileSync } from "node:child_process";

const [from, to] = process.argv.slice(2);
if (!from) { console.error("Usage: node scripts/upgrade-notes.mjs <from-ref> [to-ref]"); process.exit(1); }

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
function snapshot(ref) {
  const files = (ref ? git("ls-tree", "-r", "--name-only", ref) : git("ls-files")).split("\n").filter(Boolean);
  const read = (p) => (ref ? git("show", `${ref}:${p}`) : fs.readFileSync(p, "utf8"));
  const all = (re) => Object.fromEntries(files.filter((f) => re.test(f)).map((f) => [f.match(re)[1], JSON.parse(read(f))]));
  const manifest = JSON.parse(read("standard.json"));
  // Rule text runs from its "**REQ-n." line to the next rule or heading.
  const text = Object.fromEntries([...read("rules/RULES.md").matchAll(/^\*\*(REQ-\d+)\. [\s\S]*?(?=\n\*\*REQ-|\n## |\n---)/gm)].map((m) => [m[1], m[0].trim()]));
  return {
    version: read("VERSION").trim(),
    changelog: read("CHANGELOG.md"),
    rules: Object.fromEntries(manifest.rules.map((r) => [r.id, { ...r, text: text[r.id] }])),
    tasks: all(/^definitions\/tasks\/(.+)\.json$/),
    definitions: all(/^definitions\/(?!tasks\/|_schema\/)([^/]+\/.+)\.json$/),
    traps: Object.fromEntries(manifest.traps.map((t) => [t.id, t])),
    industries: Object.fromEntries(manifest.industries.map((i) => [i.id, i])),
    examples: all(/^examples\/([^/]+)\/expected\.json$/),
    schemas: all(/^definitions\/_schema\/(.+)\.schema\.json$/),
  };
}

const a = snapshot(from), b = snapshot(to);
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const diff = (key) => ({
  added: Object.keys(b[key]).filter((k) => !(k in a[key])).sort(),
  removed: Object.keys(a[key]).filter((k) => !(k in b[key])).sort(),
  changed: Object.keys(b[key]).filter((k) => k in a[key] && !same(a[key][k], b[key][k])).sort(),
});

// Field-by-field differences, e.g. "tool.description" or "signals.positive".
const show = (v) => (v === undefined ? "(none)" : JSON.stringify(v));
function fields(x, y, path = "") {
  if (same(x, y)) return [];
  const object = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (object(x) && object(y)) return [...new Set([...Object.keys(x), ...Object.keys(y)])].flatMap((k) => fields(x[k], y[k], path ? `${path}.${k}` : k));
  if (Array.isArray(x) && Array.isArray(y)) {
    const has = (list, v) => list.some((i) => same(i, v));
    const added = y.filter((v) => !has(x, v)), removed = x.filter((v) => !has(y, v));
    const parts = [added.length && `added ${added.map(show).join(", ")}`, removed.length && `removed ${removed.map(show).join(", ")}`].filter(Boolean);
    return [`\`${path}\`: ${parts.join("; ") || "reordered"}`];
  }
  return [`\`${path}\`: ${show(x)} → ${show(y)}`];
}
const details = (x, y) => fields(x, y).filter((f) => !f.startsWith("`version`")).map((f) => `\n  - ${f}`).join("");

// Changelog rows newer than the "from" release.
const rows = [];
for (const section of b.changelog.split(/^## /m).slice(1)) {
  const title = section.split("\n")[0].trim();
  if (title === a.version) break;
  for (const m of section.matchAll(/^\| (added|changed|removed) \| (.+) \| ([^|]+) \|$/gm)) rows.push({ kind: m[1], what: m[2], impact: m[3].trim() });
}

const target = /^## Unreleased\n+\|/m.test(b.changelog) ? "unreleased" : b.version;
const out = [`# Upgrading the standard: ${a.version} → ${target}`, ""];
const say = (...lines) => out.push(...lines);
const bullets = (list) => say(...list.map((x) => `- ${x}`), "");
const code = (id) => `\`${id}\``;

const rules = diff("rules"), tasks = diff("tasks"), defs = diff("definitions"), traps = diff("traps"), industries = diff("industries"), examples = diff("examples"), schemas = diff("schemas");
const lowers = rows.filter((r) => r.impact === "may lower scores");
const breaking = rows.filter((r) => /breaking: true/.test(r.what) || r.kind === "removed");

say("## Should I upgrade?", "");
bullets([
  lowers.length ? `**Your scan score may go down.** ${lowers.length} change(s) can lower it, listed below.` : "No change here is expected to lower your score.",
  breaking.length ? `**Breaking:** ${breaking.length} change(s) remove something or change its meaning.` : "Nothing is removed or marked breaking.",
  `${rules.added.length} new rule(s), ${rules.changed.length} changed rule(s), ${tasks.added.length} new task(s), ${tasks.changed.length} changed task(s).`,
  "Your score only changes when the scanner you use moves to the new release.",
]);
if (lowers.length) { say("### Changes that may lower scores", ""); bullets(lowers.map((r) => r.what)); }
if (breaking.length) { say("### Breaking changes", ""); bullets(breaking.map((r) => r.what)); }

if (rules.added.length + rules.changed.length + rules.removed.length) {
  say("## Rules", "");
  for (const id of rules.added) say(`### New: ${id}`, "", b.rules[id].text, "");
  for (const id of rules.changed) {
    const x = a.rules[id], y = b.rules[id];
    say(`### Changed: ${id}`, "");
    if (x.text !== y.text) say("**Before**", "", x.text, "", "**Now**", "", y.text, "");
    const fields = ["severity", "area", "scan", "scanNote"].filter((f) => x[f] !== y[f]);
    if (fields.length) bullets(fields.map((f) => `${f}: ${x[f]} → ${y[f]}`));
  }
  for (const id of rules.removed) say(`### Removed: ${id}`, "");
}

if (tasks.added.length + tasks.changed.length + tasks.removed.length) {
  say("## Tasks", "", "A task matters to you only if your site offers it.", "");
  bullets([
    ...tasks.added.map((id) => `**New** ${code(id)} (${b.tasks[id].risk}; ${b.tasks[id].industries.join(", ")}): ${b.tasks[id].description}`),
    ...tasks.changed.map((id) => `**Changed** ${code(id)} ${a.tasks[id].version} → ${b.tasks[id].version}${details(a.tasks[id], b.tasks[id])}`),
    ...tasks.removed.map((id) => `**Removed** ${code(id)}`),
  ]);
}

const names = (title, d, extra) => {
  const list = [["New", d.added], ["Changed", d.changed], ["Removed", d.removed]].filter(([, l]) => l.length);
  if (!list.length) return;
  say(`## ${title}`, "", ...(extra ? [extra, ""] : []));
  bullets(list.map(([label, l]) => `**${label}:** ${l.map(code).join(", ")}`));
};
names("Platform definitions", defs);
for (const id of defs.changed) say(`- ${code(id)} ${a.definitions[id].version} → ${b.definitions[id].version}${details(a.definitions[id], b.definitions[id])}`);
if (defs.changed.length) say("");
names("Industries", industries);
names("False-positive traps", traps, "These stop a scanner reporting things your site doesn't do.");
names("Example sites", examples);
names("File formats", schemas, "Matters if your tooling validates or reads these files.");

if (rows.length) {
  say("## Full change list", "", "| Change | What | Score impact |", "| --- | --- | --- |", ...rows.map((r) => `| ${r.kind} | ${r.what} | ${r.impact} |`), "");
}
process.stdout.write(out.join("\n"));
