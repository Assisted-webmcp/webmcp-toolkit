#!/usr/bin/env node
import { checkPaths, formatText } from "../src/run.js";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const paths = args.filter((a) => !a.startsWith("--"));

if (flags.has("--help") || paths.length === 0) {
  console.log(`webmcp-check <file-or-folder>... [--json] [--strict]

Checks WebMCP tool definitions against the rules that can be verified from the file.
  --json    print the report as JSON
  --strict  treat warnings as failures
Exit code 0 when everything passes, 1 when not, 2 on bad usage.`);
  process.exit(paths.length === 0 && !flags.has("--help") ? 2 : 0);
}

const report = checkPaths(paths, { strict: flags.has("--strict") });
console.log(flags.has("--json") ? JSON.stringify(report, null, 2) : formatText(report));
process.exit(report.ok ? 0 : 1);
