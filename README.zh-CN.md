# TurnDrill

[English](README.md) · MIT · Node.js 22+ · ESM · 零运行时依赖

一次请求以 `turn/completed` 结束，里面的 `status` 却可能是 `failed`。你的宿主会误报成功吗？如果解码器不认识新的错误码，会丢掉这条终态通知吗？

TurnDrill 在本地重放六组合成的 Codex app-server 通知，每组都在同一线程再发一轮成功输入，检查宿主能否恢复。无需账号、模型或在线服务。

## 先试一遍

在空目录运行以下命令，从 [npm](https://www.npmjs.com/package/turndrill) 下载指定版本并启动演示宿主。预期输出六行 PASS。

```sh
npx --yes turndrill@0.1.1 demo
```

也可以从 GitHub Release 直接运行同一版本的安装包。

```sh
npm exec --yes --ignore-scripts --package=https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/turndrill-0.1.1.tgz -- turndrill demo
```

[交互演示](https://antares-ethan.github.io/turndrill/#zh) · [下载离线 HTML](https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/TurnDrill-0.1.1.html) · [复现历史案例](https://github.com/antares-ethan/turndrill/tree/v0.1.1/history)

## 同一次失败，两种漏报

| 历史案例 | 修复前 | 修复后 |
| --- | --- | --- |
| [codex-acp #874](https://github.com/agentclientprotocol/codex-acp/pull/874) | ACP v1 的四个失败输入都返回 `end_turn` | 四次均返回错误 `-32603` |
| [T3 Code #28040](https://github.com/pingdotgg/t3code/pull/28040) | 解码器丢弃两条含 `modelNotFound` 的终态通知 | 两次均收到失败回调 |

只检查固定历史版本，对端和输入均为合成数据。ACP v1 未协商 sessionFailure，T3 只到客户端通知分发层，未执行编排层和界面。这些结果不代表当前版本存在问题或上游采用了本工具。

## 在项目中使用

在项目根目录安装开发依赖并运行本地 CLI。提交生成的锁文件，便于 CI 复用同一版本。

```sh
npm install --ignore-scripts --save-dev turndrill@0.1.1
bin=./node_modules/.bin/turndrill
"$bin" demo
```

### 离线安装

在干净目录下载后，可对照 [SHA256SUMS](https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/SHA256SUMS) 核对文件。安装和测试可全程断网。

```sh
curl -fLO https://github.com/antares-ethan/turndrill/releases/download/v0.1.1/turndrill-0.1.1.tgz
npm install --prefix "$(pwd -P)" --offline --ignore-scripts --no-audit --no-fund ./turndrill-0.1.1.tgz
bin=./node_modules/.bin/turndrill
"$bin" demo
```

### 在独立进程检查三种可控宿主

下面的示例应用监听活动流，分别模拟正常、误报成功和没有观测。它仅用于确认 CI 接线。逐条运行，后两条应返回非零。

```sh
cp node_modules/turndrill/examples/consumer.mjs ./consumer.mjs
"$bin" check --json -- node "$PWD/consumer.mjs" healthy  # 0
"$bin" check --json -- node "$PWD/consumer.mjs" faulty   # 1
"$bin" check --json -- node "$PWD/consumer.mjs" silent   # 2
```

### 接入自己的宿主

先按[接入说明](INTEGRATION.md)编写可信离线桥接程序。下方的 bridge.mjs 由你提供。也可使用[离线 CI 脚本](examples/offline.sh)，它要求提供 BRIDGE 的绝对路径，缺失时返回 2。内置 demo 仅运行演示。

```sh
"$bin" check --json --timeout 10000 -- node "$PWD/bridge.mjs"
```

| 用例 | 首轮预期 |
| --- | --- |
| error-known / error-unknown | 有独立错误通知，以失败结束 |
| terminal-known / terminal-unknown | 只有失败终态，也应失败 |
| success / retry-success | 正常成功，或可重试错误后成功 |

已知和未知以旧 T3 枚举为准。`modelNotFound` 是向前兼容性探针。重试用例仅检查最终状态。当前不测重复文本、界面卡死或模型行为。

退出码 **0** 全部通过，**1** 发现回归，**2** 至少一项未判定，**64** 参数错误。混合结果用 `--json` 查看每项。缺少有效观测、标识不符、启动异常、超时均为未判定。要报告解码丢弃，必须提供直接证据。

## 导入与构建

```js
import { input, sha256, assess } from "turndrill";
const batch = input("terminal-known");
console.log(sha256(batch));
// 从宿主取得两次观测后调用 assess("terminal-known", { observations })。
```

源码 ZIP 解压后依次执行 `npm ci --ignore-scripts`、`npm test` 和 `npm pack`。编译器与 Node 类型仅供开发。源码 ZIP 内含历史桥接程序、固定版本、复现步骤和验证脚本，不含上游源码或工具。
