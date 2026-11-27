# 内置服务端密钥的部署包

本次提供的新密钥仅保存在 agents/solver/index.js。模型名和接口地址保持原配置，EdgeOne 环境变量优先于包内配置。此包不含 .env。请使用私有仓库或 CLI 部署，普通静态 ZIP 上传不能注册 Agent。

# 导入 EdgeOne Agent 的要求

这是高中拍照解题网站的 Agent 迁移版。导入时保留现有页面设计和功能。

- 必须使用 EdgeOne Makers Agents 项目。源码入口 `agents/solver/index.js`，路由 `/solver`，使用 `onRequest(context)` 与 `context.env`，无需 Agent 框架依赖。
- 前端为所有 `/solver` 请求发送合法的 `Makers-Conversation-Id`。使用 multipart/form-data 原图上传，字段 `imageFile`，禁止缩小像素或有损重编码；90 度旋转为无损 PNG。
- `edgeone.json` 的 Agent 单次执行上限为 3600 秒，应用模型调用上限为 600 秒。Agent 每 15 秒发送等待事件；模型使用 Chat Completions SSE；前端只显示最终验证过的完整结果。
- 在 Agent 环境变量设置 `AI_API_KEY`、`AI_BASE_URL=https://ai1.dbcc.cc.cd/v1`、`AI_MODEL=gpt-6.1-sol`。本包密钥仅内置于服务端 Agent，环境变量可覆盖；前端不含密钥。
- 源码构建：`npm ci`、`npm run build`、前端输出 `dist`。Agent 源码根目录为 `agents`。不要把项目迁回 `cloud-functions` 或 `edge-functions`；不要用 SPA 重写覆盖 `/solver`。
- 用 Git 或 `edgeone makers deploy` 部署。不要直接把预构建 ZIP 上传到普通 Pages 静态文件入口后宣称 Agent 已生效。
- 按用户要求，不调用真实模型进行测试；使用模拟上游、接口与浏览器测试。

完整 Windows 命令和上线检查见 README.md。
