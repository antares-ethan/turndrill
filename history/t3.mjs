import { readFileSync } from "node:fs";
import { Deferred, Effect, Logger, Queue, Sink, Stdio, Stream } from "effect";
import * as Client from "./client.ts";

const { turns } = JSON.parse(readFileSync(0, "utf8"));
const observations = [];
const logger = Logger.map(Logger.formatStructured, ({ message, annotations }) => {
  observations.at(-1)?.logs.push({ message, annotations });
});

const run = Effect.gen(function* () {
  const queue = yield* Queue.unbounded();
  const client = yield* Client.make(Stdio.make({
    args: Effect.succeed([]), stdin: Stream.fromQueue(queue),
    stdout: () => Sink.drain, stderr: () => Sink.drain,
  }));
  for (const method of ["turn/started", "error", "turn/completed"]) {
    yield* client.handleServerNotification(method, params =>
      Effect.sync(() => observations.at(-1).received.push({ method, params })));
  }
  for (const events of turns) {
    const barrier = yield* Deferred.make();
    yield* client.handleUnknownServerNotification(method =>
      method === "drill/drained" ? Deferred.succeed(barrier, true) : Effect.void);
    observations.push({ received: [], logs: [] });
    for (const frame of [...events, { method: "drill/drained", params: {} }]) {
      yield* Queue.offer(queue, Buffer.from(JSON.stringify(frame) + "\n"));
    }
    yield* Deferred.await(barrier);
  }
});
await Effect.runPromise(Effect.scoped(run).pipe(Effect.provide(Logger.layer([logger]))));
for (const entry of observations) {
  const start = entry.received.find(f => f.method === "turn/started")?.params;
  const ends = entry.received.filter(f => f.method === "turn/completed");
  const drop = entry.logs.find(l => l.annotations.operation === "decode-notification-payload"
    && l.annotations.method === "turn/completed");
  if (!start || ends.length > 1) throw Error("Ambiguous callbacks");
  const end = ends[0]?.params;
  entry.threadId = end?.threadId ?? start.threadId;
  entry.turnId = end?.turn.id ?? start.turn.id;
  entry.status = end?.turn.status ?? (drop && "discarded");
  entry.dropEvidence = drop?.message;
}
console.log(JSON.stringify({ observations }));
