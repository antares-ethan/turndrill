// Synthetic demonstration only. In a real bridge observe the application instead.
import { readFileSync } from "node:fs";
const { turns } = JSON.parse(readFileSync(0, "utf8"));
const observations = turns.map(events => {
  const { threadId, turn } = events.find(event => event.method === "turn/completed").params;
  return {
    threadId, turnId: turn.id,
    status: process.argv[2] === "broken" ? "completed" : turn.status,
  };
});
console.log(JSON.stringify({ observations }));
