import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { scenarios, input } from "../dist/index.js";
import { run } from "../dist/host.js";

const lab = resolve(process.argv[2]);
const count = Number(process.argv[3] ?? 1);
if (!Number.isSafeInteger(count) || count < 1) throw Error("Invalid repeat count");
const here = fileURLToPath(new URL(".", import.meta.url));
const hosts = readFileSync(here + "revisions.txt", "utf8").trim().split("\n").map(line => {
  const [name, repo, revision] = line.split(" ");
  return { name, repo, revision, layer: name.startsWith("acp") ? "ACP v1 prompt" : "notification dispatch" };
});
const tasks = hosts.flatMap(({ name }) => scenarios.map(id => ({ name, id })));
const rows = [];
let cursor = 0;
async function worker() {
  while (cursor < tasks.length * count) {
    const n = cursor++;
    const { name, id } = tasks[n % tasks.length];
    const args = name.startsWith("acp")
      ? [here + "acp.mjs", lab + "/" + name, lab + "/node_modules/tsx/dist/loader.mjs"]
      : [lab + "/tdeps/" + name + "/t3.mjs"];
    const { result, output } = await run(id, process.execPath, args, 20000);
    rows[n] = { name, ...result, output };
    if (result.verdict === "inconclusive") console.error(n, name, id, result.reason);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
const repeats = Array.from({ length: count }, (_, i) => {
  const matrix = rows.slice(i * tasks.length, (i + 1) * tasks.length);
  const hash = createHash("sha256").update(JSON.stringify(matrix)).digest("hex");
  return { iteration: i + 1, hash };
});
const matrix = rows.slice(0, tasks.length);
const differences = rows.flatMap((row, i) =>
  JSON.stringify(row) === JSON.stringify(matrix[i % tasks.length]) ? [] : [{ i, row }]);
const inputs = Object.fromEntries(scenarios.map(id => [id, input(id)]));
console.log(JSON.stringify({ node: process.version, hosts, inputs, matrix, repeats, differences }, null, 2));
if (rows.some(row => row.verdict === "inconclusive")) process.exitCode = 2;
else if (differences.length) process.exitCode = 1;
