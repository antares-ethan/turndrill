# Bridge contract v1 · 宿主接入

Install [TurnDrill from npm](https://www.npmjs.com/package/turndrill) as a development dependency with Node.js 22 or later. Run the demo to verify the CLI before connecting your own bridge.

使用 Node.js 22 或更高版本，将 TurnDrill 安装为开发依赖。先用内置演示验证 CLI，再接入自己的桥接程序。

```sh
npm install --ignore-scripts --save-dev turndrill@0.1.1
./node_modules/.bin/turndrill demo
```

The unit of work is one case with two sequential turns. Run a trusted executable with absolute paths. The CLI creates a clean working directory per case and gives the child a minimal environment with scratch home and temp paths, Node's binary directory and system command paths. It does not forward arbitrary credentials. This is **not a security sandbox**. Disable live backends and enforce network and filesystem isolation in your test environment. Never launch a personal logged-in CLI.

```sh
./node_modules/.bin/turndrill check --case terminal-known --json -- node "$PWD/bridge.mjs"
```

1. Read one UTF-8 JSON object followed by LF and EOF from stdin. It has `version: 1` and `turns: [firstFrames, recoveryFrames]`. Each frame has `method` and `params`. See `turndrill fixtures` for the full six-case map. The child gets only its input, with no verdict or scenario label.
2. Start a test session. Drive a real prompt, wait for the host's turn request, then send that turn's frames through its normal decoder in order. Use the started turn for the turn/start response if needed. Await a bound result or a proven decoder drop and a dispatch barrier. Repeat with the second prompt on the same session. Map native identifiers back to the supplied ones. Never manufacture a result from the injected frames.
3. Print one JSON object, maximum 64 KiB, to stdout and exit zero even on a detected regression. Write diagnostics separately to a local test log if needed. The CLI ignores stderr. Return nonzero on setup, transport or observation failure.

Example output for a host reporting first-turn failure and successful recovery follows.

```json
{"observations":[{"threadId":"drill","turnId":"turn-1","status":"failed"},{"threadId":"drill","turnId":"turn-2","status":"completed"}]}
```

Allowed statuses are `completed`, `failed` and `discarded`. For the last include a nonempty `dropEvidence` string from the decoder. Silence is inconclusive. The CLI validates bindings and compares status, trusting the bridge's evidence. It cannot authenticate observations. It omits raw replies and evidence from its summary. Preserve sanitized diagnostics in your harness if needed. The source ZIP contains working ACP and T3 bridges and a separate historical evidence verifier.

The per-case deadline includes startup and shutdown. On POSIX the runner kills the host process group on timeout and cleans up remaining group members after exit. On Windows only the direct child is terminated. Do not detach grandchildren. The runner removes its scratch directory.

## Offline CI · 离线持续集成

From an empty directory, point to the source ZIP's extracted script, the supplied tarball and your own trusted bridge. Optional trailing arguments go to the bridge. Stdout contains the check JSON on a successful launch. Preserve the exit code. A missing or unreadable bridge and installation errors return 2.

在空目录中指定源码 ZIP 解压后的脚本、安装包和自己的可信桥接程序。额外参数会传给宿主。请保留命令退出码，缺失或不可读的桥接程序及安装错误均返回 2。没有真实宿主时请单独运行 demo。

```sh
BRIDGE=/absolute/bridge.mjs sh /absolute/examples/offline.sh /absolute/turndrill-0.1.1.tgz
```

## Using the ESM API

Keep TurnDrill a dev dependency. Use `scenarios`, `input(id)`, `sha256(input(id))` and `assess(id, { observations })`. Hash the default UTF-8 JSON.stringify payload before any binding. For dynamic IDs call `input(id, threadId, firstId, nextId)` or map IDs at the transport boundary. Normalize observations back to drill, turn-1 and turn-2 for assessment. Wire the frames into the existing Codex app-server stdio test double, preserving initialization, request IDs and framing. Collect the real consumer's final status and second-turn result independently. Use `exitCode(results)` to gate CI. This package implements a test input and observation contract. It does not ship a full app-server.

中文接入要点：每例启动一个可信离线进程，从标准输入读取一份 JSON。两轮必须使用同一会话，逐轮驱动真实宿主。仅替换下游服务，等待解码回调或请求结果，再按上方格式输出一份 JSON。显式丢弃需附 `dropEvidence`，沉默或初始化失败返回非零。CLI 仅核对绑定和状态，原始证据由桥接程序保存。临时目录和精简环境无法限制网络与文件访问，CI 需另行隔离。Windows 只清理直接子进程。

在项目中以开发依赖导入 `input`。对默认输入计算摘要，再绑定动态标识。沿用现有的 stdio 测试替身，仅注入通知。将实际观测映射回默认标识后交给 `assess`。
