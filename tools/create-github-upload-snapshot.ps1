[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][ValidatePattern('^V[0-9]+\.[0-9]+\.[0-9]+(-[A-Za-z0-9-]+)?$')][string]$Version,
  [string]$ProjectRoot = ''
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($ProjectRoot)) { $ProjectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')) }
$ProjectRoot = [IO.Path]::GetFullPath($ProjectRoot)
$target = Join-Path $ProjectRoot ("迭代版本\$Version")
if (Test-Path -LiteralPath $target) { throw "Refusing to overwrite an existing version snapshot: $target" }
New-Item -ItemType Directory -Path $target -Force | Out-Null
$excludedDirectories = @('.git','node_modules','dist','test-results','.tmp','.pnpm-store','迭代版本','本地支持资料')
$excludedFiles = @('.env.local','*.local','*.log','*.dump','*.backup','*.pgdump','*.snapshot','*.sql.gz','*.sql.enc','*.zip','*.tar','*.tar.gz')
$args = @($ProjectRoot,$target,'/E','/COPY:DAT','/DCOPY:DAT','/R:1','/W:1','/XJ','/NFL','/NDL','/NP')
foreach($directory in $excludedDirectories){ $args += '/XD'; $args += (Join-Path $ProjectRoot $directory) }
foreach($file in $excludedFiles){ $args += '/XF'; $args += $file }
$proc = Start-Process -FilePath 'robocopy.exe' -ArgumentList $args -Wait -PassThru -NoNewWindow
if ($proc.ExitCode -gt 7) { throw "Snapshot copy failed with robocopy exit code $($proc.ExitCode)" }
$targetLength = $target.Length
$forbidden = Get-ChildItem -LiteralPath $target -Force -Recurse -File | Where-Object {
  $relative = $_.FullName.Substring($targetLength).TrimStart('\')
  $segments = $relative -split '\\'
  @($segments | Where-Object { $_ -in @('node_modules','dist','test-results','.tmp','.pnpm-store','迭代版本','本地支持资料') }).Count -gt 0 -or
  $_.Name -in @('.env.local') -or $_.Name -match '\.(dump|backup|pgdump|snapshot|zip|log)$'
}
if ($forbidden) { throw "Snapshot contains forbidden files: $($forbidden.FullName -join ', ')" }
@"
# FoodDay $Version 上传文件清单

本目录是从项目根目录生成的独立安全快照。上传时进入本目录并选择其中全部内容上传到 GitHub 仓库根目录。

包含源码、测试、迁移、文档、工具、GitHub Actions 和构建配置。未包含真实用户数据、数据库备份、恢复目录、密码、Token、`.env.local`、`node_modules`、构建缓存或临时文件。
"@ | Set-Content -LiteralPath (Join-Path $target 'UPLOAD_FILE_LIST.md') -Encoding UTF8
@"
# FoodDay $Version 删除文件清单

本安全快照没有要求删除项目源文件。不要删除项目根目录中的原始资料，也不要删除其他历史版本目录。

GitHub 网页上传时，如果目标仓库中存在上一版本的旧构建产物，应按 GitHub 页面实际文件差异处理。不要上传本地支持资料和数据库恢复资料。
"@ | Set-Content -LiteralPath (Join-Path $target 'DELETE_FILE_LIST.md') -Encoding UTF8
@"
# FoodDay $Version 版本说明

- 快照目录：`$target`
- 状态：待用户验收和手动上传
- Pages：游客体验版，不注入真实 Supabase 配置
- 本地支持资料：已排除
- Git 操作：未提交、未推送、未创建标签
"@ | Set-Content -LiteralPath (Join-Path $target 'VERSION_NOTES.md') -Encoding UTF8
$files = Get-ChildItem -LiteralPath $target -Force -Recurse -File
$manifest = [ordered]@{
  generatedAt = (Get-Date).ToUniversalTime().ToString('o')
  version = $Version
  source = $ProjectRoot
  target = $target
  robocopyExitCode = $proc.ExitCode
  payloadFiles = $files.Count
  payloadBytes = [int64](($files | Measure-Object Length -Sum).Sum)
  manifestFileExcluded = $true
  status = 'safe snapshot created; not committed or pushed'
}
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $target 'UPLOAD_SNAPSHOT_MANIFEST.json') -Encoding UTF8
Write-Output "Safe upload snapshot created: $target"
Write-Output "Payload files: $($manifest.payloadFiles), bytes: $($manifest.payloadBytes)"



