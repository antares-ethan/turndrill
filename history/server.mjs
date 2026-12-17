#!/usr/bin/env node
import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";

const { turns } = JSON.parse(process.env.DRILL);
const cwd = process.cwd();
const model = "test-model";
const thread = { id: turns[0][0].params.threadId, cwd, turns: [], status: { type: "idle" } };
const responses = {
  initialize: { userAgent: "drill/1", codexHome: cwd },
  "account/read": { account: { type: "apiKey" }, requiresOpenaiAuth: false },
  "config/read": { config: { model }, origins: {} },
  "configRequirements/read": { requirements: null },
  "model/list": { data: [{ id: model, model, displayName: model, isDefault: true, supportedReasoningEfforts: [], defaultReasoningEffort: "medium", inputModalities: ["text"] }], nextCursor: null },
  "skills/list": { data: [] },
  "thread/start": { thread, model, modelProvider: "openai", cwd, approvalPolicy: "never",
    sandbox: { type: "readOnly" }, reasoningEffort: null, instructionSources: [] },
  "thread/read": { thread },
};
let index = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const { method, id, params } = JSON.parse(line);
  appendFileSync("calls", method + "\n");
  if (id == null) continue;
  if (method === "turn/start") {
    const events = turns[index++];
    if (params.threadId !== thread.id || !events) throw Error("Unexpected prompt");
    console.log(JSON.stringify({ id, result: { turn: events[0].params.turn } }));
    for (const frame of events) console.log(JSON.stringify(frame));
  } else {
    console.log(JSON.stringify({ id, result: responses[method] ?? { data: [], nextCursor: null } }));
  }
}
