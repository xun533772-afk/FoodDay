[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$HostName,
  [int]$Port = 5432,
  [string]$Database = 'postgres',
  [Parameter(Mandatory=$true)][string]$UserName,
  [string]$BackupRoot = '',
  [string]$ClientRoot = ''
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if ([string]::IsNullOrWhiteSpace($BackupRoot)) { $BackupRoot = Join-Path $projectRoot '本地支持资料\数据库备份' }
if ([string]::IsNullOrWhiteSpace($ClientRoot)) { $ClientRoot = Join-Path $projectRoot '本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat' }
$pgDump = Join-Path $ClientRoot 'pg_dump.exe'
$pgRestore = Join-Path $ClientRoot 'pg_restore.exe'
$psql = Join-Path $ClientRoot 'psql.exe'
foreach ($tool in @($pgDump, $pgRestore, $psql)) { if (!(Test-Path -LiteralPath $tool)) { throw "Missing PostgreSQL client: $tool" } }
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$outDir = Join-Path $BackupRoot $timestamp
New-Item -ItemType Directory -Path $outDir -Force | Out-Null
$secure = Read-Host 'PostgreSQL database password (input is hidden)' -AsSecureString
$credential = [System.Net.NetworkCredential]::new('', $secure)
$oldPassword = $env:PGPASSWORD
$oldSslMode = $env:PGSSLMODE
$env:PGPASSWORD = $credential.Password
$env:PGSSLMODE = 'require'
try {
  $common = @("--host=$HostName", "--port=$Port", "--username=$UserName", "--dbname=$Database", '--no-password')
  $connectivity = Join-Path $outDir 'connectivity.txt'
  & $psql @common --command 'select current_database(), current_user, version();' --tuples-only --no-align | Set-Content -LiteralPath $connectivity -Encoding UTF8
  if ($LASTEXITCODE -ne 0) { throw 'Read-only connectivity check failed.' }
  $schemaDump = Join-Path $outDir 'public_schema.dump'
  & $pgDump @common '--schema=public' '--schema-only' '--format=custom' "--file=$schemaDump"
  if ($LASTEXITCODE -ne 0) { throw 'Public schema backup failed.' }
  $dataDump = Join-Path $outDir 'public_data.dump'
  & $pgDump @common '--schema=public' '--data-only' '--format=custom' '--no-owner' '--no-privileges' "--file=$dataDump"
  if ($LASTEXITCODE -ne 0) { throw 'Public data backup failed.' }
  $schemaList = Join-Path $outDir 'public_schema.list.txt'
  & $pgRestore '--list' $schemaDump | Set-Content -LiteralPath $schemaList -Encoding UTF8
  if ($LASTEXITCODE -ne 0) { throw 'Schema archive listing failed.' }
  $dataList = Join-Path $outDir 'public_data.list.txt'
  & $pgRestore '--list' $dataDump | Set-Content -LiteralPath $dataList -Encoding UTF8
  if ($LASTEXITCODE -ne 0) { throw 'Data archive listing failed.' }
  $metadata = @(
    "created_at=$((Get-Date).ToString('o'))",
    "host=$HostName", "port=$Port", "database=$Database", "username=$UserName", 'sslmode=require',
    "client_pg_dump=$(& $pgDump --version)", "client_pg_restore=$(& $pgRestore --version)", "client_psql=$(& $psql --version)",
    'scope=public schema only; auth, storage, project settings and role credentials excluded',
    'status=archive-readable; isolated restore not performed by this script'
  )
  $metadata | Set-Content -LiteralPath (Join-Path $outDir 'backup-metadata.txt') -Encoding UTF8
  Get-ChildItem -LiteralPath $outDir -File | Get-FileHash -Algorithm SHA256 | ForEach-Object { '{0}  {1}' -f $_.Hash, $_.Path } | Set-Content -LiteralPath (Join-Path $outDir 'manifest.sha256.txt') -Encoding ASCII
  Write-Output "Backup files created in: $outDir"
  Write-Output 'This is a public-schema database backup, not a complete Supabase disaster-recovery backup.'
}
finally {
  if ($null -eq $oldPassword) { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue } else { $env:PGPASSWORD = $oldPassword }
  if ($null -eq $oldSslMode) { Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue } else { $env:PGSSLMODE = $oldSslMode }
}

