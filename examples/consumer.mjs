// Standalone test host. This toy activity feed is independent of TurnDrill.
import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";

const mode = process.argv[2];
if (!["healthy", "faulty", "silent"].includes(mode)) throw Error("Choose a host mode");

class ActivityFeed extends EventEmitter {
  #active = new Set();
  receive({ method, params: { threadId, turn } }) {
    if (method === "turn/started") this.#active.add(turn.id);
    if (method !== "turn/completed" || !this.#active.delete(turn.id)) return;
    // Fault injection: the feed marks every finished job as successful.
    const status = mode === "faulty" ? "completed" : turn.status;
    this.emit("settled", { threadId, turnId: turn.id, status });
  }
}

const feed = new ActivityFeed();
const observations = [];
if (mode !== "silent") feed.on("settled", event => observations.push(event));
const { turns } = JSON.parse(readFileSync(0, "utf8"));
for (const frames of turns) for (const frame of frames) feed.receive(frame);
console.log(JSON.stringify({ observations }));
