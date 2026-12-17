import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { assess, exitCode, input, scenarios, sha256 } from "../dist/index.js";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
function invoke(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 8000 });
  assert.ifError(result.error);
  return result;
}
function check(source, timeout = 2000) {
  return invoke("check", "--case", "success", "--json", "--timeout", String(timeout),
    "--", process.execPath, "-e", source);
}

test("six stable inputs with a fresh recovery turn", () => {
  const fixtures = JSON.parse(invoke("fixtures").stdout);
  assert.deepEqual(scenarios.map(id => sha256(input(id))), [
    "69a4435fa633bbefe0581f47e53b4ebd05a54ca3057d03ad09c7c50623a529a2",
    "fe1b72af0f9322dfc6b430060c3932ca67442df7645acafe41f280edeb26b49f",
    "8eb2900be61c77f07f85549651dd11e3ff7cdc0d7613cf70eb34ef98858c2994",
    "b13da6ced731cea0ee2fc7507a6ca91c2d758f73caed3ea280ef315ca6dace00",
    "58b0a5c6d156ab7da3dcd22417ba1ed1c673aed648e5fe2ea276e93407cf9d72",
    "fbbde311c38e1350feb259aea822343ca6428ecc44166cb3f031dc5cdda0076f",
  ]);
  for (const id of scenarios) {
    assert.deepEqual(fixtures[id], input(id));
    assert.deepEqual(input(id).turns[1], input("success").turns[1]);
  }
  assert.equal(input("retry-success").turns[0][1].params.willRetry, true);
  const a = input("success");
  a.turns[0].pop();
  assert.equal(input("success").turns[0].length, 2);
  assert.throws(() => input("unknown"));
  assert.throws(() => input("success", "t", "a", "a"));
  assert.equal(input("success", "t", "a", "b").turns[1][0].params.turn.id, "b");
});

test("requires both bound observations, separate drop evidence and recovery", () => {
  const one = { threadId: "drill", turnId: "turn-1", status: "failed" };
  const two = { threadId: "drill", turnId: "turn-2", status: "completed" };
  const judge = (...observations) => assess("terminal-known", { observations }).verdict;
  assert.equal(judge(one, two), "pass");
  assert.equal(judge(one, { ...two, status: "failed" }), "fail");
  assert.equal(judge(one, one), "inconclusive");
  assert.equal(judge({ ...one, threadId: "wrong" }, two), "inconclusive");
  assert.equal(judge({ ...one, status: "discarded" }, two), "inconclusive");
  assert.equal(judge({ ...one, status: "discarded", dropEvidence: "decoder log" }, two), "fail");
  assert.equal(judge(one, two, two), "inconclusive");
  assert.equal(exitCode([{verdict:"fail"}, {verdict:"inconclusive"}]), 2);
});

test("demo, regression and invalid flags are distinct", () => {
  const good = invoke("demo", "--json");
  assert.equal(good.status, 0);
  assert.equal(JSON.parse(good.stdout).mode, "synthetic demo");
  assert.equal(JSON.parse(good.stdout).results.length, 6);
  const bad = invoke("demo", "--broken", "--json");
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stdout).results.filter(r => r.verdict === "fail").length, 4);
  for (const args of [["check"], ["demo","--timeout","0"], ["demo","--case","missing"], ["unknown"]])
    assert.equal(invoke(...args).status, 64);
});

test("host errors and event echoes cannot prove success", () => {
  for (const script of [
    "process.exit(1)", "", "console.log('oops')", "console.log('x'.repeat(70000))",
    "process.stdin.pipe(process.stdout)", "console.log(JSON.stringify({observations:[]}))",
  ]) {
    const bad = check(script);
    assert.equal(bad.status, 2);
    assert.equal(JSON.parse(bad.stdout).results[0].verdict, "inconclusive");
  }
  assert.equal(invoke("check","--case","success","--","/missing/turn-drill-command").status, 2);
});

test("timeout removes the scratch directory and stops the process group", {
  skip: process.platform === "win32",
}, () => {
  const dir = mkdtempSync(join(tmpdir(), "drill-test-"));
  const marker = join(dir, "marker");
  try {
    const result = check(`
      const child = require("node:child_process").spawn(process.execPath, ["-e","setInterval(()=>{},200)"]);
      require("node:fs").writeFileSync(${JSON.stringify(marker)}, JSON.stringify([process.cwd(),process.pid,child.pid]));
      setInterval(()=>{},200);
    `, 700);
    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).results[0].reason, "timeout");
    const [cwd,...pids] = JSON.parse(readFileSync(marker));
    assert.equal(existsSync(cwd), false);
    for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("offline gate refuses missing bridges before installing anything", {
  skip: process.platform === "win32",
}, () => {
  const script = fileURLToPath(new URL("../examples/offline.sh", import.meta.url));
  for (const BRIDGE of ["", "relative.mjs", "/missing/turn-drill-bridge.mjs"]) {
    const r = spawnSync("sh", [script], { env: { BRIDGE }, encoding: "utf8" });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Inconclusive/);
    assert.equal(r.stdout, "");
  }
});

test("standalone host modes propagate exact per-case verdicts", () => {
  const host = fileURLToPath(new URL("../examples/consumer.mjs", import.meta.url));
  for (const [mode, code, expected] of [
    ["healthy", 0, Array(6).fill("pass")],
    ["faulty", 1, ["fail", "fail", "fail", "fail", "pass", "pass"]],
    ["silent", 2, Array(6).fill("inconclusive")],
  ]) {
    const r = invoke("check", "--json", "--", process.execPath, host, mode);
    assert.equal(r.status, code);
    const { mode: label, results, code: reported } = JSON.parse(r.stdout);
    assert.equal(label, "external host");
    assert.equal(reported, code);
    assert.deepEqual(results.map(row => row.verdict), expected);
  }
});
