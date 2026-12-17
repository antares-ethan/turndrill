# Historical replay

Use a checkout or the GitHub source ZIP on macOS or Linux with Node 24, npm, curl, tar and shasum. Run from the package root. Only preparation downloads public dependencies and source files. Keep the temporary HOME isolated. No personal app-server, accounts or model keys are needed.

```sh
export SCRATCH="$(mktemp -d)"
env -i PATH="$PATH" HOME="$SCRATCH" TMPDIR="$SCRATCH" LAB="$SCRATCH/lab" bash -ec '
npm ci --ignore-scripts --no-fund --no-audit
npm run build
(cd history && bash prepare.sh)
# Offline from here
node history/replay.mjs "$LAB" 1 > "$HOME/replayed.json"
node history/verify.mjs "$HOME/replayed.json"
node dist/cli.js check --json -- node "$PWD/history/acp.mjs" "$LAB/acp1" "$LAB/node_modules/tsx/dist/loader.mjs"
node dist/cli.js check --json -- node "$LAB/tdeps/t31/t3.mjs"
'
```

For a stability run replace 1 with 20. Swap acp1 and t31 for acp0 and t30 to check the previous versions. Both old versions should exit 1 via the CLI. The historical replay command measures evidence completeness and consistency. The separate verifier asserts the historical differences. Save any results you need before removing the scratch directory. If setup is interrupted, rerun the block with a fresh scratch directory. GitHub public API rate limits may apply.

从源码包根目录运行以上整段命令。前半段联网下载公开源码及构建依赖，禁用第三方安装脚本。准备结束后可在断网环境执行余下命令。复跑 20 次时把重放次数 1 改为 20。需要先保存结果再清理临时目录。若下载中断，请重新创建空目录。旧版 CLI 检查预期返回 1。

[ACP #874](https://github.com/agentclientprotocol/codex-acp/pull/874) uses the actual src/index.ts in a subprocess, ACP v1 with empty capabilities, and a synthetic CODEX_PATH executable. Only setup responses and the turn stream are synthetic. The bridge records JSON-RPC replies and checks the session and number of turn/start requests. Preparation installs dependencies separately for each revision. Optional native Codex binaries are excluded.

[T3 #28040](https://github.com/pingdotgg/t3code/pull/28040) uses the original effect-codex-app-server client and its six transitive source modules from each revision. Stdio.make sends newline bytes via a queue. An unknown marker notification after each batch provides an ordered barrier outside the input hash. The bridge records actual callbacks and structured decode warnings. It checks the next batch on the same client and thread. It does not execute CodexAdapterV2, the orchestrator or any UI. Both schema blobs are pinned by Git object ID and checked against sources.sha256.

The earlier 20-run baseline used Node 24.22.3, tsx 4.23.16 and effect 4.1.2. Input hashes cover UTF-8 JSON.stringify of the default two-turn object. Matrix hashes cover the ordered compact JSON array of 24 rows, including raw observations. Per-iteration differences are indexed from zero over the flattened run. Each case starts a new bridge and the runner permits up to six concurrent cases.

## Release replay

The v0.1.1 tarball reproduced the 24 observations once with networking disabled on Node 24.22.3. The installed CLI independently returned 1, 0, 1, 0 for acp0, acp1, t30, t31. The matrix SHA-256 agreed with each of the 20 earlier runs.

`6c92a6cd72806080601d70f68ccbab555eea46d9855fa5d1c35b88a3fe110bea`

[![Explore all 24 synthetic inputs and observations](../docs/preview.png)](https://antares-ethan.github.io/turndrill/)
