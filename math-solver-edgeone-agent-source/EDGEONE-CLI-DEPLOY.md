# 拍照解题网站：EdgeOne Makers Agent CLI 部署指南

适用环境：Windows + PowerShell。编写日期：2026-10-13。已核对本机 EdgeOne CLI 1.6.41 的命令帮助及配置规则。

这份指南用于部署当前项目。CLI 流程只需要登录 EdgeOne／腾讯云账号，不需要登录 GitHub。本文不会替你发起部署，也不要求调用模型或运行模拟测试。

## 1. 需要用到哪些文件

只需最新的 `math-solver-edgeone-agent-source.zip`，不必使用 `math-solver-edgeone-agent-dist.zip`。源码包可以从当前项目目录取得：

```text
C:\Users\IT8\Desktop\Codex\math-solver\math-solver-edgeone-agent-source.zip
```

最新源码包已按你的要求在服务端 `agents/solver/index.js` 内设置新 API 密钥；本指南不重复显示密钥。模型名为 `gpt-6.1-sol`，接口地址为 **`https://ai1.dbcc.cc.cd/v1`**。地址中有 `.cd`，不要改成 `https://ai1.dbcc.cc/v1`。

解压后的主要文件如下：

```text
解压后的项目根目录/
├── agents/
│   └── solver/
│       └── index.js       Agent 入口及服务端默认模型配置
├── server/
│   └── solve.js           原图处理、模型请求、解题及总结逻辑
├── shared/                结果校验和事件流解析
├── assets/                示例图片
├── scripts/
│   └── build.mjs          生成前端与自包含 Agent 产物
├── index.html             网站页面
├── app.js                 上传及结果展示
├── samples.js             示例题
├── icons.js
├── styles.css
├── ui.css
├── favicon.svg
├── package.json           构建命令与依赖
├── package-lock.json      固定依赖版本
├── edgeone.json           Agent 及前端构建配置
└── EDGEONE-CLI-DEPLOY.md   本指南
```

`dist` 文件夹会由构建命令自动生成。`agents`、`server`、`shared` 和 `scripts` 都要保留。不要只拿 `index.html` 部署。

**使用最新 ZIP 解压出的文件夹执行下文命令。** 原始工作目录的 Agent 只读环境变量，而最新 ZIP 内的 Agent 已有你要求的默认密钥；两者的配置来源不同。源码包不含 `.env`，按本指南不需要手动补建它。包内有服务端密钥，请保留在本机或私有仓库，不上传到公开仓库。

## 2. 解压到一个新的文件夹

打开 Windows PowerShell，执行：

```powershell
$sourceZip = 'C:\Users\IT8\Desktop\Codex\math-solver\math-solver-edgeone-agent-source.zip'
$deployDir = 'C:\Users\IT8\Desktop\math-solver-agent-deploy'
Expand-Archive -LiteralPath $sourceZip -DestinationPath $deployDir
Set-Location -LiteralPath $deployDir
Get-ChildItem
```

如果目标文件夹已存在，请将 `$deployDir` 改成新的目录名再执行，例如 `math-solver-agent-deploy-2`，避免把新旧配置混在一起。

运行 `Get-ChildItem` 后应直接看到 `package.json`、`edgeone.json`、`agents`、`index.html`。如果看到的只有一个外层文件夹，先进入那层文件夹。后面所有命令都在这个**项目根目录**执行。

## 3. 安装 Node.js 与 EdgeOne CLI

先检查电脑上有没有 Node.js 和 npm：

```powershell
node --version
npm.cmd --version
```

如果提示找不到命令，从 [Node.js 官网](https://nodejs.org/) 安装 **Node.js 24 LTS**，安装后关闭并重新打开 PowerShell，再进入上一步的部署目录。当前电脑已有 Node.js 时，通常无需重新安装；CLI 新版建议使用 Node.js 22.19.0 以上。

安装或更新 EdgeOne CLI：

```powershell
npm.cmd install -g edgeone@latest
edgeone.cmd --version
```

Windows 下本文统一使用 `npm.cmd`、`edgeone.cmd`，避免 PowerShell 对 `.ps1` 脚本的执行策略限制。若装完后提示找不到 `edgeone.cmd`，先重新打开终端；也可查看 `$env:APPDATA\npm` 是否在 PATH 中。

## 4. 登录 EdgeOne

使用腾讯云中国站账号：

```powershell
edgeone.cmd login --site china
```

命令会打开浏览器，按页面提示登录并授权，完成后返回 PowerShell，等待登录成功提示。这里只是登录 EdgeOne，不是登录模型服务。

如果你的项目在腾讯云国际站，请改用：

```powershell
edgeone.cmd login --site global
```

登录站点要与项目所在控制台一致。可查看当前登录身份：

```powershell
edgeone.cmd whoami
```

## 5. 写入适配 CLI 的构建配置

用记事本打开部署目录中的配置文件：

```powershell
notepad.exe .\edgeone.json
```

将文件内容全部替换为下面的 JSON，保存并关闭记事本：

```json
{
  "installCommand": "npm ci",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "agents": {
    "dir": "agents",
    "timeout": 1800
  }
}
```

这里明确指定 `dist` 为静态前端输出，Agent 入口仍由源码根目录的 `agents` 自动发现。不要在终端中 `cd dist` 后再部署。

**为什么用 1800 秒：** 官方 Agents 快速开始文档给出的上限是 3600 秒，但本机 CLI 1.6.41 的配置校验只允许 `agents.timeout` 最大为 1800。原包配置是 3600，使用这版 CLI 时可能在构建前被拒绝，因此本指南采用兼容值。1800 秒是 Agent 最大运行时间，网站内部模型请求仍为 600 秒（10 分钟），无需修改模型等待时间。当前解题功能不使用沙箱工具，因此该配置不必包含 `sandbox`。

## 6. 安装项目依赖并构建

在项目根目录执行：

```powershell
npm.cmd ci
npm.cmd run build
```

构建成功会显示 `Build complete`。可检查两个文件是否生成：

```powershell
Test-Path .\dist\index.html
Test-Path .\dist\agents\solver\index.js
```

两行都应输出 `True`。这一步仅生成部署文件，不调用模型。构建日志中的 `no embedded credentials` 是通用提示；最新源码包中已存在的服务端默认配置会随着 Agent 入口被保留，并不会被该日志删除。

不需要执行 `npm test`，不需要启动 `npm run dev`，也不需要执行 `edgeone makers init`。项目本身已有 Agent 入口。

## 7. 通过 CLI 创建或更新 Makers 项目

在 PowerShell 设置项目名。下面的 `photo-tutor-agent` 是示例，可替换为你要使用的英文名称：

```powershell
$projectName = 'photo-tutor-agent'
```

首次部署使用你账号中尚未占用的项目名，CLI 会按流程创建项目。不要使用已有的重要网站名称，因为同名部署可能更新它。

执行正式部署命令：

```powershell
edgeone.cmd makers deploy . -n $projectName -e production --skip-ai-gateway-sync
```

- `.`：部署当前源码根目录。CLI 会根据 `edgeone.json` 构建静态前端和 Agent。
- `-n`：项目名；后续使用相同名字更新同一个项目。
- `-e production`：部署正式环境。
- `--skip-ai-gateway-sync`：本项目使用你提供的自定义模型服务，跳过 Makers 自带模型网关配置的自动同步。

这条命令才会把项目发送到 EdgeOne。初次执行时，如 CLI 提示确认创建项目或补充项目设置，按终端提示完成；等待构建与发布结束，不要在等待期间关闭终端。Agent 的平台依赖可能需要由 CLI 额外下载。

完成后应在输出中看到部署成功信息和网站 URL。打开它访问首页；`http://localhost:4173/` 仍然只是本地地址，不能作为公网网站地址。

### 如果要更新已经存在的项目

本机原工作目录的 `.edgeone/project.json` 记录过项目名 `26100601`。这只说明本地曾关联这个名字，不能据此确认它已经支持 Agent 或属于你的当前登录账号。只有你确认它是你要更新的项目时，才将 `$projectName` 改为 `26100601`。

当前 CLI 帮助明确要求：通过 CLI 更新的已有项目必须属于 **direct upload（直接上传）类型**。这里的“直接上传类型”指项目的部署来源，**不表示只发布静态文件**；支持 Agent 的 CLI 会识别 `agents` 并构建运行产物。

若目标是从 Git 模板创建的项目，CLI 可能拒绝更新。此时可选一个新的名字让 CLI 创建项目，或继续使用该项目本来的 Git 部署流程。无需为了本次 CLI 流程先去创建一个必须关联 GitHub 的模板项目。

`makers link` 主要用于关联平台项目、同步配置和本地调试，使用 `deploy -n` 时不是必需前置步骤。若项目已存在且想关联，使用：

```powershell
edgeone.cmd makers link -n $projectName
```

不要从别的文件夹复制 `.edgeone` 登录或项目缓存到新目录。

## 8. 检查平台环境变量是否覆盖了包内新密钥

首次创建项目且没有设置这些环境变量时，Agent 使用包内默认配置。无需把密钥写入网页、`app.js`、`edgeone.json` 或部署命令。

如果更新的是已有项目，请在该项目控制台查看生产环境变量：

| 变量 | 当前项目应使用的配置 |
| --- | --- |
| `AI_API_KEY` | 包内已设置本次提供的新密钥；平台如有旧值，更新为新值或移除旧的覆盖值 |
| `AI_BASE_URL` | `https://ai1.dbcc.cc.cd/v1` |
| `AI_MODEL` | `gpt-6.1-sol` |
| `AI_TIMEOUT_MS` | 留空使用默认值，或填 `600000` |
| `AI_ALLOWED_ORIGINS` | 通常留空；遇到明确的来源校验失败时填写实际公网 origin |

**平台已有的非空环境变量会覆盖包内默认值。** 单纯上传包含新密钥的包，不能替换平台环境变量中的旧密钥。保存环境变量修改后，重新运行第 7 步部署命令。

## 9. 上线后确认 Agent 已生效

在 EdgeOne Makers 控制台找到本次 CLI 创建／更新的项目，在 Agent 功能或部署详情中确认注册了 `solver`，路由为 `/solver`。单次运行上限应与本次配置一致，即 1800 秒。

可以只检查连通性和配置，不提交真实题目。把下面地址替换成 CLI 输出的实际网站 URL，然后在 PowerShell 执行：

```powershell
$siteUrl = 'https://替换为实际部署域名'
$headers = @{ 'Makers-Conversation-Id' = 'conv_deploy_check_20261013' }
Invoke-RestMethod -Uri ($siteUrl.TrimEnd('/') + '/solver') -Headers $headers -Method Get
```

这是诊断 GET 请求，不调用模型，也不是模拟测试。预期看到：

```text
version         : edgeone-agent-v1
environment     : edgeone-agent
timeoutSeconds  : 600
configured      : True
```

当前源码的 `platformMaxSeconds` 是写死的 `3600`，并非从 EdgeOne 读取。按本指南部署时实际配置为 `1800`，判断生效值要看部署配置和平台运行设置，不能用这个诊断字段判断。

不要直接在地址栏打开 `/solver` 来判断路由是否正常：平台要求请求携带 `Makers-Conversation-Id`，普通地址栏请求没有这个头，可能返回 400。网站本身会自动携带。

## 10. 后续更新如何执行

如果只是修改部署目录里的页面或服务端代码，保存后执行：

```powershell
npm.cmd run build
edgeone.cmd makers deploy . -n $projectName -e production --skip-ai-gateway-sync
```

每次都使用同一项目名。打开网站后刷新页面即可查看更新。

如果我后续提供新的源码 ZIP，建议先解压到新目录，再重新执行本指南第 5 步的配置调整。最新源码包本身内置服务端默认密钥，部署不需要重新压缩成 ZIP。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 不知道要不要 GitHub | 按本文 CLI 流程不需要；只登录 EdgeOne 账号 |
| `npm.ps1`／`edgeone.ps1` 被禁止执行 | 使用本文的 `npm.cmd`／`edgeone.cmd` |
| 找不到 `package.json` | 当前不在源码根目录，先进入有该文件的目录 |
| Agent 超时配置校验错误／必须不大于 1800 | 按第 5 步将 `agents.timeout` 改为 `1800` |
| 提示目标项目必须是 direct upload 类型 | 改用一个新项目名由 CLI 创建，或采用原项目 Git 部署 |
| 提示未登录／看不到已有项目 | 核对 `login --site china/global`、账号及项目名 |
| 首页 404 或缺少脚本字体 | 确认 `outputDirectory` 是 `dist`，且本地构建成功 |
| 首页可打开，但 `/solver` 返回 404 或 HTML | 检查部署日志是否构建了 agent-node、是否注册 solver；从源码根目录重新部署 |
| 直接访问 `/solver` 返回 400 | 使用第 9 步带会话头的诊断命令，或从首页访问 |
| 解题提示服务尚未配置 | 是否用了最新内置密钥源码包；检查平台模型配置覆盖值 |
| 模型认证失败 | 检查平台是否仍用旧密钥，以及服务商是否启用新密钥 |
| HTTP 504 | 分清平台终止和上游服务商超时；10 分钟应用设置不能覆盖上游 API 网关自己的限制 |
| 第一次构建下载依赖慢或失败 | 先保留完整错误信息，检查电脑到 npm 服务的连接，再重新执行，不要改掉 Agent 入口 |

## 官方参考与命令核对

- [Agents 快速开始及 CLI 部署](https://pages.edgeone.ai/document/agents-quick-start)
- [无框架 Agent handler](https://pages.edgeone.ai/document/framework-agent)
- [EdgeOne CLI](https://pages.edgeone.ai/document/edgeone-cli)

可在电脑上查看当前安装版本的帮助，以它实际接受的参数为准：

```powershell
edgeone.cmd --version
edgeone.cmd login --help
edgeone.cmd makers deploy --help
edgeone.cmd makers link --help
```

本文已核对命令和文件结构，未执行公网部署、未调用真实模型、未运行模拟测试。
