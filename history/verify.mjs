// Historical acceptance criteria live outside both bridges and the generic CLI.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { input, message, sha256, scenarios, assess } from "../dist/index.js";

const data = JSON.parse(readFileSync(process.argv[2], "utf8"));
const { matrix, repeats, differences } = data;
assert.deepEqual(differences, []);
assert.ok(repeats.length);
assert.equal(matrix.length, 24);
const hash = createHash("sha256").update(JSON.stringify(matrix)).digest("hex");
for (const repeat of repeats) assert.equal(repeat.hash, hash);
const pins = readFileSync(new URL("revisions.txt", import.meta.url), "utf8").trim().split("\n");
assert.deepEqual(data.hosts.map(h => [h.name, h.repo, h.revision].join(" ")), pins);
for (const id of scenarios) {
  const payload = input(id);
  assert.deepEqual(data.inputs[id], payload);
  for (const { name } of data.hosts) {
    const row = matrix.find(r => r.id === id && r.name === name);
    assert.equal(row.sha256, sha256(payload));
    assert.deepEqual(JSON.parse(JSON.stringify(assess(id, row.output))),
      (({ name, output, ...summary }) => summary)(row));
    const failure = !id.includes("success");
    const lost = name === "t30" && id.endsWith("unknown");
    const bug = lost || (name === "acp0" && failure);
    assert.equal(row.verdict, bug ? "fail" : "pass");
    assert.equal(row.recovery, "completed");
    for (const [i, entry] of row.output.observations.entries()) {
      const events = payload.turns[i];
      if (name.startsWith("acp")) {
        assert.equal(entry.reply.id, i + 3);
        if (i === 0 && failure && name === "acp1") {
          assert.equal(entry.reply.error.code, -32603);
          assert.equal(entry.reply.error.data.codexErrorInfo, events.at(-1).params.turn.error.codexErrorInfo);
          assert.ok(entry.reply.error.data.message.trim());
        } else assert.equal(entry.reply.result.stopReason, "end_turn");
      } else if (lost && i === 0) {
        assert.equal(entry.status, "discarded");
        assert.deepEqual(entry.received.map(e => e.method), ["turn/started"]);
        assert.deepEqual(entry.logs.map(l => l.annotations.method), events.slice(1).map(e => e.method));
        for (const log of entry.logs) assert.match(log.message, /failed to decode/);
      } else {
        assert.deepEqual(entry.logs, []);
        assert.deepEqual(entry.received.map(e => e.method), events.map(e => e.method));
        const turn = entry.received.at(-1).params.turn;
        assert.equal(turn.status, events.at(-1).params.turn.status);
        if (failure && i === 0) assert.equal(turn.error.message, message);
      }
    }
  }
}
console.log(repeats.length, "stable matrices ·", matrix.length, "cases each ·", hash);
