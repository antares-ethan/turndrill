import { createHash } from "node:crypto";

export const scenarios = [
  "error-known", "error-unknown", "terminal-known", "terminal-unknown",
  "success", "retry-success",
] as const;
export type Scenario = typeof scenarios[number];
export type Outcome = "failed" | "completed";
export const message = "Synthetic provider failure";

export function expected(id: Scenario): Outcome {
  return id === "success" || id === "retry-success" ? "completed" : "failed";
}

function frames(id: Scenario, threadId: string, turnId: string) {
  const failed = expected(id) === "failed";
  const willRetry = id === "retry-success";
  const error = {
    message, codexErrorInfo: id.endsWith("-unknown") ? "modelNotFound" : "internalServerError",
    additionalDetails: null, misalignment: null,
  };
  const turn = {
    id: turnId, clientTurnId: null, rootTurnId: null, items: [], itemsView: "notLoaded",
    status: "inProgress", error: null, startedAt: 1782622440, completedAt: null, durationMs: null,
  };
  const notification = { method: "error", params: { threadId, turnId, willRetry, error } } as const;
  return [
    { method: "turn/started", params: { threadId, turn } },
    ...(willRetry || id.startsWith("error-") ? [notification] : []),
    { method: "turn/completed", params: { threadId, turn: {
      ...turn, status: expected(id), error: failed ? error : null,
      completedAt: 1782622441, durationMs: 1000,
    } } },
  ] as const;
}

/** Two sequential prompts on one synthetic thread. Contains no oracle or case name. */
export function input(id: Scenario, thread = "drill", first = "turn-1", next = "turn-2") {
  if (!scenarios.includes(id) || !thread || !first || !next || first === next)
    throw new Error("Invalid scenario or binding");
  return { version: 1, turns: [frames(id, thread, first), frames("success", thread, next)] } as const;
}
export type Input = ReturnType<typeof input>;
export function sha256(payload: Input): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}
