import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const DRILL = readFileSync(0, "utf8");
const root = resolve(process.argv[2]);
const child = spawn(process.execPath, ["--import", process.argv[3], root + "/src/index.ts"], {
  env: { HOME: process.cwd(), CODEX_HOME: process.cwd(), PATH: process.env.PATH,
    CODEX_PATH: fileURLToPath(new URL("server.mjs", import.meta.url)), DRILL },
  stdio: ["pipe", "pipe", "inherit"],
});
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
let seq = 0;
async function request(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params }) + "\n");
  for (;;) {
    const { value, done } = await lines.next();
    if (done) throw Error("ACP disconnected");
    const frame = JSON.parse(value);
    if (frame.id === seq && !frame.method) return frame;
  }
}
try {
  const init = await request("initialize", { protocolVersion: 1, clientCapabilities: {} });
  if (init.result?.protocolVersion !== 1) throw Error(JSON.stringify(init.error));
  const open = await request("session/new", { cwd: process.cwd(), mcpServers: [] });
  if (!open.result?.sessionId) throw Error(JSON.stringify(open.error));
  const observations = [];
  for (const events of JSON.parse(DRILL).turns) {
    const reply = await request("session/prompt", {
      sessionId: open.result.sessionId, prompt: [{ type: "text", text: "test" }],
    });
    const { threadId, turn } = events[0].params;
    const calls = readFileSync("calls", "utf8").split("\n");
    if (open.result.sessionId !== threadId ||
        calls.filter(x => x === "turn/start").length !== observations.length + 1)
      throw Error("Missing or unrelated app-server request");
    const status = reply.result?.stopReason === "end_turn" ? "completed"
      : reply.error?.code === -32603 && reply.error.data?.codexErrorInfo ? "failed" : undefined;
    observations.push({ threadId, turnId: turn.id, status, reply });
  }
  console.log(JSON.stringify({ observations }));
} finally {
  child.stdin.end();
}
