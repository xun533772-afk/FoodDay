[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$HostName,
  [int]$Port = 5432,
  [string]$Database = 'postgres',
  [Parameter(Mandatory=$true)][string]$UserName,
  [string]$ClientRoot = ''
)
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if ([string]::IsNullOrWhiteSpace($ClientRoot)) { $ClientRoot = Join-Path $projectRoot '本地支持资料\开发工具\PostgreSQL\FoodDay-Tools\pg17-client-flat' }
$psql = Join-Path $ClientRoot 'psql.exe'
if (!(Test-Path -LiteralPath $psql)) { throw "Missing PostgreSQL client: $psql" }
$dns = Resolve-DnsName -Name $HostName -ErrorAction SilentlyContinue
Write-Output 'DNS records:'
$dns | Where-Object Type -in @('A','AAAA') | Format-Table Name,Type,IPAddress -AutoSize
$targets = @($dns | Where-Object Type -in @('A','AAAA') | Select-Object -ExpandProperty IPAddress -Unique)
if ($targets.Count -gt 0) {
  Write-Output 'TCP connectivity:'
  foreach ($target in $targets) {
    $ok = Test-NetConnection -ComputerName $target -Port $Port -InformationLevel Quiet -WarningAction SilentlyContinue
    Write-Output "$target`:$Port = $ok"
  }
}
$secure = Read-Host 'PostgreSQL database password (input is hidden)' -AsSecureString
$credential = [System.Net.NetworkCredential]::new('', $secure)
$oldPassword = $env:PGPASSWORD
$oldSslMode = $env:PGSSLMODE
$env:PGPASSWORD = $credential.Password
$env:PGSSLMODE = 'require'
try {
  $args = @("--host=$HostName", "--port=$Port", "--username=$UserName", "--dbname=$Database", '--no-password', '--command=select current_database(), current_user, version();', '--tuples-only', '--no-align')
  & $psql @args
  if ($LASTEXITCODE -ne 0) { throw "PostgreSQL connection failed with exit code $LASTEXITCODE" }
}
finally {
  if ($null -eq $oldPassword) { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue } else { $env:PGPASSWORD = $oldPassword }
  if ($null -eq $oldSslMode) { Remove-Item Env:PGSSLMODE -ErrorAction SilentlyContinue } else { $env:PGSSLMODE = $oldSslMode }
}

