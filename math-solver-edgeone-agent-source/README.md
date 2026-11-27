# 内置服务端密钥的部署包

本次提供的新密钥仅保存在 agents/solver/index.js。模型名和接口地址保持原配置，EdgeOne 环境变量优先于包内配置。此包不含 .env。请使用私有仓库或 CLI 部署，普通静态 ZIP 上传不能注册 Agent。

# 题目拍一下：EdgeOne Agent 版

Windows CLI 部署请优先阅读 [EDGEONE-CLI-DEPLOY.md](EDGEONE-CLI-DEPLOY.md)。该指南说明最新内置服务端密钥源码包的用法，并根据本机 CLI 1.6.41 的 1800 秒配置限制提供兼容配置。

现有高中拍照解题网站已迁移为静态前端 + EdgeOne Agent。前端请求 `/solver`，后端入口是 `agents/solver/index.js`。上传继续保留原始图片字节，不缩放、不重编码 JPEG；旋转使用无损 PNG。

每道新解析包含“考查总结”：考查重点、考查方式、关键构造过程，概括题目目标、定理或模型的适用条件，以及从已知条件构造这些条件的关键桥梁。总结随解析保存在文字历史中，并包含在复制和打印内容中。旧历史没有总结时仍可查看，重新解析可生成总结。

## 部署前准备

这是 Agent 项目，需要使用 EdgeOne Makers 的 Agents 项目与 Git / CLI 部署流程。不要继续将旧的 `math-solver-edgeone-fixed.zip` 上传到普通静态文件入口。普通 Node.js 云函数的 120 秒上限不适用于已正确部署的 Agent 入口。

`edgeone.json` 配置 Agent 单次执行上限 3600 秒。网站模型调用仍最多等待 600 秒（10 分钟），浏览器额外留 30 秒传输时间。Agent 每 15 秒返回等待事件，并请求上游流式输出；只有最终完整结果通过校验后才展示解析。发送等待事件用于保持连接活跃，不能突破平台执行上限，也不能修复模型服务自身的 504。

Agent 支持无需框架的 handler，不需要安装 OpenAI Agents SDK；此项目直接使用平台提供的 `context.request`、`context.env`。不使用 Agent 会话存储或沙箱工具保存题目和原图。

## 环境变量

在 EdgeOne Agent 项目的环境变量页面设置下列值，并选择生产环境；使用预览部署时也设置预览环境。保存后重新部署。

| 名称 | 值 |
| --- | --- |
| `AI_API_KEY` | 包内 Agent 已设置默认密钥；若平台已有旧值，请更新或移除，填写时不要加 Bearer 前缀 |
| `AI_BASE_URL` | `https://ai1.dbcc.cc.cd/v1` |
| `AI_MODEL` | `gpt-6.1-sol` |
| `AI_TIMEOUT_MS` | `600000`，可不填，默认即 10 分钟 |
| `AI_ALLOWED_ORIGINS` | 通常留空；若同源请求被平台代理改写且丢失来源标识，填写网站完整 origin，例如 `https://example.com` |

本交付包已在服务端 Agent 默认配置中内置本次提供的密钥、接口地址与模型名。平台环境变量可覆盖默认值；已有 AI_API_KEY 环境变量仍需同步更新或移除旧值。源码包重新构建会保留 Agent 内的配置，前端没有密钥。不要把此包提交到公开仓库。

## 方式一：Git 部署

1. 在 EdgeOne Makers 的 Agents 页面创建项目，选择 Node Agent Starter 或导入已有 Git 仓库。
2. 把本项目源码提交到 GitHub、Gitee 或 Coding 仓库。本地 `.env`、`node_modules`、旧 ZIP、抓取的 HTML 文档和测试输出不提交。
3. 项目根目录选本项目目录。安装命令 `npm ci`，构建命令 `npm run build`，前端输出目录 `dist`。保留源码根目录的 `agents/` 和 `edgeone.json`，确保平台识别到 `solver` Agent。
4. 设置上表环境变量，再执行部署。
5. 在部署详情打开平台生成的网站 URL，首页仍是拍照解题页面。在 Agents / 路由管理确认 `solver` 已注册为 `/solver`，且执行时长配置为 3600 秒。

如果项目界面只有静态文件上传、云函数管理，没有 Agent 运行配置，请改用 Agents 项目入口。

## 方式二：CLI 部署

在 PowerShell 中依次执行。`项目名` 换成控制台创建的实际 Agent 项目名称，不要包含尖括号。

```powershell
cd C:\Users\IT8\Desktop\Codex\math-solver
npm.cmd install -g edgeone
edgeone.cmd login
edgeone.cmd makers link
npm.cmd ci
npm.cmd run build
edgeone.cmd makers deploy -n 项目名
```

关联后按提示选择已创建的项目。在部署时确认平台使用当前目录的 `edgeone.json` 和 `agents/`。部署成功后打开命令返回的公网地址。环境变量修改后需要重新部署。

## 本地运行

Node.js 20.12+。本地 `.env` 沿用已有密钥和模型配置。

```powershell
cd C:\Users\IT8\Desktop\Codex\math-solver
npm.cmd ci
npm.cmd run build
npm.cmd run dev
```

需要重新生成交付 ZIP 时，在 PowerShell 执行 `npm.cmd run package`；会生成源码包和构建产物备份包。ZIP 适合保存或导入 Agent 项目源码，不能用于普通 Pages 静态上传来注册 Agent。

打开 `http://localhost:4173/`。修改后重新执行 build；服务端改动后重启 dev。如果端口已占用，可先 `$env:PORT=4174` 再启动。

要验证 EdgeOne 平台运行环境，可关联项目后在源码根目录执行 `edgeone.cmd makers dev`，访问 CLI 提示的地址。本项目的 `npm run dev` 是轻量本地模拟，不等同于生产 Agent 环境。

## 上线检查

打开网站后，在浏览器开发者工具的 Network 面板查看 `GET /solver`：应返回 JSON，`version` 为 `edgeone-agent-v1`、`environment` 为 `edgeone-agent`、`timeoutSeconds` 为 `600`、`platformMaxSeconds` 为 `3600`、`configured` 为 `true`。该请求不调用模型。不要直接在地址栏访问 `/solver` 来判断是否成功，因为地址栏请求不携带平台必需的会话头。

前端自动生成并在当前标签页保存合法的 `Makers-Conversation-Id`，所有 Agent 请求携带该头。上传字段仍是 `imageFile`；当前应用上限为 10 MB 原图和 15 MB 请求。若平台或账号实际上传额度更低，可通过 `AI_MAX_IMAGE_BYTES`、`AI_MAX_REQUEST_BYTES` 配置更低值；应用不会自动降低清晰度。

常见失败：

- 404 或 HTML：首页部署成功但 Agent 未注册，检查 Agents 项目、`agents/solver/index.js` 和 `/solver` 路由，取消覆盖该路由的 SPA 重写。
- 400 会话标识：确认前端为新版、刷新页面，检查 `Makers-Conversation-Id` 是否被代理删除。
- 未配置服务：检查生产/预览环境的 `AI_API_KEY`、`AI_MODEL` 并重新部署。
- 约 30/120 秒 504：检查实际请求是否仍进入旧云函数，以及 Agent 配置是否生效。
- Agent 已生效但上游返回 HTTP 504：上游 API 网关提前超时，需要服务商修复或更换模型/接口；Agent 无法覆盖上游网关限制。

服务端只记录阶段与耗时，不记录密钥、原图或题目。浏览器只保留解析文字历史，不保存上传图片。实际模型的视觉能力、准确率和延迟取决于自定义服务商，迁移测试没有调用真实模型接口。

## 文件

- `agents/solver/index.js`：Agent handler、会话标识检查与等待流。
- `server/solve.js`：输入校验、原图编码、模型流式请求、解析结果校验。
- `shared/sse.js`：前后端共享事件流解析。
- `scripts/build.mjs`：前端打包与自包含 Agent 构建，无密钥。
- `dist/`：前端静态产物与自包含 Agent 入口。
- `math-solver-edgeone-agent-source.zip`：用于导入/迁移的源码包，包含部署说明与服务端默认密钥，不含 node_modules。
- `math-solver-edgeone-agent-dist.zip`：预构建产物备份，不能按普通静态 ZIP 上传方式注册 Agent。

验证：`npm test` 使用模拟响应，不产生真实模型调用费用。前端的示例解析始终明确标记。

官方文档：[Agents 快速开始](https://pages.edgeone.ai/document/agents-quick-start)、[框架与无框架 handler](https://pages.edgeone.ai/document/framework-agent)。
