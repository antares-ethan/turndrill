#!/usr/bin/env node
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { run } from "./host.js";
import { exitCode, input, scenarios } from "./index.js";

const help = `Usage: turndrill demo [--broken] [options]
       turndrill check [options] -- command [args...]
       turndrill fixtures
Options: --json   --case <id>   --timeout <ms> (default 10000 per case)
Cases: ${scenarios.join(", ")}
Use absolute host paths. Each case runs in a fresh temporary directory.
Exit 0 pass, 1 regression, 2 inconclusive, 64 invalid arguments.`;

async function main(argv: string[]) {
  const [mode, ...args] = argv;
  if (mode === "--help" || mode === "-h") return console.log(help);
  const separator = args.indexOf("--");
  const host = separator === -1 ? [] : args.splice(separator).slice(1);
  const { values } = parseArgs({ args, options: {
    json: { type: "boolean" }, broken: { type: "boolean" },
    case: { type: "string" }, timeout: { type: "string", default: "10000" },
  } });
  const timeout = Number(values.timeout);
  const selected = scenarios.filter(id => values.case === undefined || values.case === id);
  if (mode === "fixtures" && argv.length === 1) {
    return console.log(JSON.stringify(Object.fromEntries(scenarios.map(id => [id, input(id)]))));
  }
  if (!selected.length || !Number.isInteger(timeout) || timeout < 1 || timeout > 2147483647 ||
      !(mode === "demo" && separator === -1 || mode === "check" && host[0] && !values.broken))
    throw new Error("usage");
  if (mode === "demo") {
    host.push(process.execPath, fileURLToPath(new URL("../examples/sample.mjs", import.meta.url)));
    if (values.broken) host.push("broken");
  }
  const label = mode === "demo" ? "synthetic demo" : "external host";
  const results = [];
  for (const id of selected) {
    const { result } = await run(id, host[0]!, host.slice(1), timeout);
    results.push(result);
  }
  const code = exitCode(results);
  process.exitCode = code;
  if (values.json) return console.log(JSON.stringify({ mode: label, code, results }));
  console.log("TurnDrill · " + label);
  for (const row of results) {
    console.log(row.verdict.toUpperCase().padEnd(13), row.id.padEnd(17),
      "expected", row.expected, "observed", row.actual ?? "?", "next", row.recovery ?? "?",
      row.reason ?? "");
  }
}

main(process.argv.slice(2)).catch(error => {
  if (error.message === "usage" || error.code?.startsWith("ERR_PARSE_ARGS")) {
    console.error(help);
    process.exitCode = 64;
  } else {
    console.error("Inconclusive. Check host arguments and temporary directory access.");
    process.exitCode = 2;
  }
});
