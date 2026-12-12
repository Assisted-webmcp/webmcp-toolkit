import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, basename } from "node:path";
import { checkDefinition } from "./check.js";

// Definition files are *.json files that are not schemas and not under a "tasks" folder.
function collect(target) {
  const st = statSync(target);
  if (st.isFile()) return [target];
  const files = [];
  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const p = join(target, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "tasks" || entry.name.startsWith("_")) continue;
      files.push(...collect(p));
    } else if (entry.name.endsWith(".json") && !["industries.json", "traps.json"].includes(entry.name)) files.push(p);
  }
  return files.sort();
}

export function checkPaths(paths, { strict = false } = {}) {
  const results = [];
  for (const target of paths) {
    let files;
    try { files = collect(target); } catch { results.push({ file: target, problems: [{ rule: "file", level: "error", message: "Cannot read this path" }] }); continue; }
    for (const file of files) {
      let def;
      try { def = JSON.parse(readFileSync(file, "utf8")); } catch (e) { results.push({ file, problems: [{ rule: "format", level: "error", message: `Not valid JSON: ${e.message}` }] }); continue; }
      results.push({ file, problems: checkDefinition(def) });
    }
  }
  const errors = results.flatMap((r) => r.problems).filter((p) => p.level === "error").length;
  const warnings = results.flatMap((r) => r.problems).filter((p) => p.level === "warn").length;
  return { results, errors, warnings, ok: errors === 0 && !(strict && warnings > 0), files: results.length };
}

export function formatText(report, cwd = process.cwd()) {
  const lines = [];
  for (const r of report.results) {
    const name = relative(cwd, r.file) || basename(r.file);
    if (!r.problems.length) { lines.push(`ok    ${name}`); continue; }
    for (const p of r.problems) lines.push(`${p.level === "error" ? "FAIL" : "warn"}  ${name}  ${p.rule}  ${p.message}`);
  }
  lines.push("", `${report.files} file(s): ${report.errors} error(s), ${report.warnings} warning(s)`);
  return lines.join("\n");
}
