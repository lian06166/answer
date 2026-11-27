param([switch]$EmbedApiKey)
$ErrorActionPreference = 'Stop'
# Run after npm run build. .NET creates forward-slash ZIP paths, which EdgeOne accepts.
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$distDir = Join-Path $projectRoot 'dist'
$zipPath = Join-Path $projectRoot 'math-solver-edgeone-agent-dist.zip'
if (-not (Test-Path -LiteralPath (Join-Path $distDir 'index.html'))) { throw 'Run npm run build first.' }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$deploymentConfig = @{}
if ($EmbedApiKey) {
  foreach ($line in Get-Content -LiteralPath (Join-Path $projectRoot '.env')) {
    if ($line -match '^(AI_API_KEY|AI_BASE_URL|AI_MODEL)=(.*)$') { $deploymentConfig[$Matches[1]] = $Matches[2].Trim() }
  }
  if (-not $deploymentConfig['AI_API_KEY'] -or -not $deploymentConfig['AI_BASE_URL'] -or -not $deploymentConfig['AI_MODEL']) { throw 'Model credentials missing from local .env.' }
}
function Get-ArchiveText($file, $relative) {
  if (-not $EmbedApiKey) { return $null }
  if ($relative -eq 'agents/solver/index.js') {
    $text = [System.IO.File]::ReadAllText($file.FullName)
    $anchor = 'const suppliedEnv = context.env || {};'
    if (-not $text.Contains($anchor)) { throw 'Agent configuration anchor missing.' }
    $configJson = ConvertTo-Json -InputObject $deploymentConfig -Compress
    $replacement = 'const suppliedEnv = ' + $configJson + ';' + "`n" + '  for (const [key, value] of Object.entries(context.env || {})) { if (value != null && value !== ' + "''" + ') suppliedEnv[key] = value; }'
    return $text.Replace($anchor, $replacement)
  }
  if ($relative -eq 'README.md' -or $relative -eq 'MAKER-IMPORT.md') {
    $text = [System.IO.File]::ReadAllText($file.FullName)
    $text = $text.Replace('构建不读取 `.env`，不内置密钥。此前 `.env` 中的 `DEPLOY_EMBED_API` 已不再使用。不要把 `.env` 提交到仓库或上传到普通静态目录。', '本交付包已在服务端 Agent 默认配置中内置本次提供的密钥、接口地址与模型名。平台环境变量可覆盖默认值；已有 AI_API_KEY 环境变量仍需同步更新或移除旧值。源码包重新构建会保留 Agent 内的配置，前端没有密钥。不要把此包提交到公开仓库。')
    $text = $text.Replace('你之前提供的密钥，本地已保存在 `.env`，不要加 `Bearer` 前缀', '包内 Agent 已设置默认密钥；若平台已有旧值，请更新或移除，填写时不要加 Bearer 前缀')
    $text = $text.Replace('包含部署说明，不含密钥或 node_modules', '包含部署说明与服务端默认密钥，不含 node_modules')
    $text = $text.Replace('密钥不在包内，不写入前端或生成产物。本地 `.env` 仅供本地使用。', '本包密钥仅内置于服务端 Agent，环境变量可覆盖；前端不含密钥。')
    return "# 内置服务端密钥的部署包`n`n本次提供的新密钥仅保存在 agents/solver/index.js。模型名和接口地址保持原配置，EdgeOne 环境变量优先于包内配置。此包不含 .env。请使用私有仓库或 CLI 部署，普通静态 ZIP 上传不能注册 Agent。`n`n" + $text
  }
  return $null
}
function Write-ArchiveEntry($archive, $file, $relative) {
  $entry = $archive.CreateEntry($relative, [System.IO.Compression.CompressionLevel]::Optimal)
  $output = $entry.Open()
  try {
    $text = Get-ArchiveText $file $relative
    if ($null -ne $text) {
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($text)
      $output.Write($bytes, 0, $bytes.Length)
    } else {
      $input = [System.IO.File]::OpenRead($file.FullName)
      try { $input.CopyTo($output) } finally { $input.Dispose() }
    }
  } finally { $output.Dispose() }
}
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
$stream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::CreateNew)
$archive = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
try {
  Get-ChildItem -LiteralPath $distDir -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($distDir.Length + 1).Replace('\','/')
    Write-ArchiveEntry $archive $_ $relative
  }
} finally { $archive.Dispose(); $stream.Dispose() }
Write-Output $zipPath

$sourceZipPath = Join-Path $projectRoot 'math-solver-edgeone-agent-source.zip'
if (Test-Path -LiteralPath $sourceZipPath) { Remove-Item -LiteralPath $sourceZipPath -Force }
$sourceStream = [System.IO.File]::Open($sourceZipPath, [System.IO.FileMode]::CreateNew)
$sourceArchive = New-Object System.IO.Compression.ZipArchive($sourceStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
try {
  $files = @('index.html','styles.css','ui.css','app.js','icons.js','samples.js','favicon.svg','edgeone.json','package.json','package-lock.json','.env.example','.gitignore','README.md','MAKER-IMPORT.md','EDGEONE-CLI-DEPLOY.md') | ForEach-Object { Get-Item -LiteralPath (Join-Path $projectRoot $_) }
  foreach ($dir in @('agents','server','shared','assets','scripts','tests')) { $files += @(Get-ChildItem -LiteralPath (Join-Path $projectRoot $dir) -Recurse -File) }
  foreach ($file in $files) {
    $relative = $file.FullName.Substring($projectRoot.Length + 1).Replace('\','/')
    Write-ArchiveEntry $sourceArchive $file $relative
  }
} finally { $sourceArchive.Dispose(); $sourceStream.Dispose() }
Write-Output $sourceZipPath
