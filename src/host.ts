import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, delimiter, join } from "node:path";
import { assess, input, type Scenario } from "./index.js";

interface Capture { output?: unknown; issue?: string }

function capture(command: string, args: string[], cwd: string, payload: string, timeout: number) {
  return new Promise<Capture>((resolve) => {
    const group = process.platform !== "win32";
    const child = spawn(command, args, {
      cwd, detached: group, stdio: ["pipe", "pipe", "ignore"],
      env: {
        HOME: cwd, USERPROFILE: cwd, TMPDIR: cwd, TMP: cwd, TEMP: cwd,
        PATH: [dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter),
      },
    });
    let issue: string | undefined;
    let stdout = "";
    let bytes = 0;
    function terminate() {
      if (!child.pid) return;
      try {
        if (group) process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch { /* already stopped */ }
    }
    function stop(reason: string) {
      issue ??= reason;
      terminate();
      child.stdout.destroy();
      child.stdin.destroy();
    }
    const timer = setTimeout(() => stop("timeout"), timeout);
    child.on("error", () => stop("spawn failed"));
    child.stdin.on("error", () => stop("input pipe failed"));
    child.stdout.on("error", () => stop("output pipe failed"));
    child.stdout.setEncoding("utf8").on("data", (data: string) => {
      bytes += Buffer.byteLength(data);
      if (bytes > 65536) stop("output limit exceeded");
      else stdout += data;
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (group) terminate();
      if (issue) return resolve({ issue });
      if (code !== 0) return resolve({ issue: "host exited abnormally" });
      try { resolve({ output: JSON.parse(stdout) }); }
      catch { resolve({ issue: "invalid host JSON" }); }
    });
    child.stdin.end(payload + "\n");
  });
}

export async function run(id: Scenario, command: string, args: string[], timeout: number) {
  const cwd = await mkdtemp(join(tmpdir(), "turndrill-"));
  try {
    const { output, issue } = await capture(command, args, cwd, JSON.stringify(input(id)), timeout);
    return { result: assess(id, output, issue), output };
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3 });
  }
}
