import { expected, input, sha256, type Scenario, type Outcome } from "./fixtures.js";
export * from "./fixtures.js";

export type Verdict = "pass" | "fail" | "inconclusive";
export interface Observation {
  threadId: string;
  turnId: string;
  status: Outcome | "discarded";
  dropEvidence?: string;
}

function read(value: unknown, turnId: string): Observation["status"] | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<Observation>;
  if (row.threadId !== "drill" || row.turnId !== turnId) return null;
  if (row.status === "discarded" && typeof row.dropEvidence === "string" &&
      row.dropEvidence.trim()) return row.status;
  return row.status === "completed" || row.status === "failed" ? row.status : null;
}

/** Compare bound observations, never infer a result from a sent event. */
export function assess(id: Scenario, output: unknown, issue?: string) {
  const rows = (output as { observations?: unknown } | null)?.observations;
  const pair = Array.isArray(rows) && rows.length === 2 ? rows : [];
  const actual = read(pair[0], "turn-1");
  const recovery = read(pair[1], "turn-2");
  const target = expected(id);
  const reason = issue ?? (!actual || !recovery ? "missing or invalid observations"
    : actual !== target ? "first turn mismatch"
    : recovery !== "completed" ? "recovery mismatch" : undefined);
  const verdict: Verdict = issue || !actual || !recovery ? "inconclusive" : reason ? "fail" : "pass";
  return { id, sha256: sha256(input(id)), expected: target, actual, recovery, verdict, reason };
}

export function exitCode(results: readonly { verdict: Verdict }[]) {
  if (!results.length || results.some(r => r.verdict === "inconclusive")) return 2;
  return results.some(r => r.verdict === "fail") ? 1 : 0;
}
