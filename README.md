# TurnDrill

[简体中文](README.zh-CN.md) · MIT · Node.js 22+ · ESM · zero runtime dependencies

A `turn/completed` event can carry `status: "failed"`. Does your host report success anyway? What if a new error code makes the decoder drop that event altogether?

TurnDrill replays six synthetic Codex app-server sequences locally. A second prompt on the same thread checks recovery after each one. No account, model or live service is required.

## Try it

Run this in an empty directory to try [TurnDrill on npm](https://www.npmjs.com/package/turndrill). The demo uses a toy host and prints six PASS lines.

```sh
npx --yes turndrill@0.1.1 demo
```

You can also run the same tarball directly from the GitHub Release.

```sh
npm exec --yes --ignore-scripts --package=https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/turndrill-0.1.1.tgz -- turndrill demo
```

[Explore the matrix](https://antares-ethan.github.io/turndrill/) · [Offline HTML](https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/TurnDrill-0.1.1.html) · [Reproduce the cases](https://github.com/antares-ethan/turndrill/tree/v0.1.1/history)

## Two historical failure modes

| Pinned comparison | Before | After |
| --- | --- | --- |
| [codex-acp #874](https://github.com/agentclientprotocol/codex-acp/pull/874) | All four failed prompts returned `end_turn` | All four returned error `-32603` |
| [T3 Code #28040](https://github.com/pingdotgg/t3code/pull/28040) | The decoder dropped two terminal events carrying `modelNotFound` | Both callbacks delivered the failure |

These checks use synthetic peers and pinned historical code. ACP v1 ran without sessionFailure capability. T3 coverage ends at client notification dispatch and excludes orchestration and UI. The results imply neither a current vulnerability nor upstream adoption.

## Use it in a project

Install the development dependency at your project root and run the local CLI. Commit the lockfile so CI can use the same version.

```sh
npm install --ignore-scripts --save-dev turndrill@0.1.1
bin=./node_modules/.bin/turndrill
"$bin" demo
```

### Offline installation

Download in a clean directory and compare the file with [SHA256SUMS](https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/SHA256SUMS). Installation and all checks can then run offline.

```sh
curl -fLO https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/turndrill-0.1.1.tgz
npm install --prefix "$(pwd -P)" --offline --ignore-scripts --no-audit --no-fund ./turndrill-0.1.1.tgz
bin=./node_modules/.bin/turndrill
"$bin" demo
```

### Check three controlled host modes in a separate process

The example activity feed tests CI wiring. Run the commands individually. The last two checks intentionally return nonzero.

```sh
cp node_modules/turndrill/examples/consumer.mjs ./consumer.mjs
"$bin" check --json -- node "$PWD/consumer.mjs" healthy  # 0
"$bin" check --json -- node "$PWD/consumer.mjs" faulty   # 1
"$bin" check --json -- node "$PWD/consumer.mjs" silent   # 2
```

### Connect your own host

Write a trusted offline bridge as described in the [integration guide](INTEGRATION.md). Supply your own bridge.mjs below. The [offline CI script](examples/offline.sh) requires an absolute BRIDGE path and exits 2 if missing. The demo command runs only a toy consumer.

```sh
"$bin" check --json --timeout 10000 -- node "$PWD/bridge.mjs"
```

| Cases | Expected first result |
| --- | --- |
| error-known / error-unknown | failed with an independent error notification |
| terminal-known / terminal-unknown | failed from the terminal event alone |
| success / retry-success | completed, including after a retryable error |

Known and unknown refer to the old T3 schema. `modelNotFound` is a forward-compatibility probe. The retry case checks terminal status only. TurnDrill does not measure duplicate text, hangs in a GUI or model behavior.

Exit **0** for all pass, **1** for a mismatch, **2** for any inconclusive case, **64** for invalid arguments. With mixed results, inspect `--json` for each verdict. Missing, unbound or malformed observations, startup failures and timeouts are inconclusive. A proven decoder drop requires explicit evidence.

## Import or build

```js
import { input, sha256, assess } from "turndrill";
const batch = input("terminal-known");
console.log(sha256(batch));
// After observing both prompts in your own host, call assess("terminal-known", { observations }).
```

From the source ZIP run `npm ci --ignore-scripts`, `npm test` and `npm pack`. The compiler and Node types are development dependencies. The source ZIP also includes the historical bridges, pinned sources list, replay instructions and a verifier. Upstream code and tools are excluded.
