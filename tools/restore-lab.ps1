#Requires -Version 7.4
# Synthetic fixtures only. No database URL or external archive arguments accepted.
[CmdletBinding()]
param()
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'This lab uses Windows DPAPI.' }
$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'FoodDay-Recovery'
$bin = Join-Path $root 'tools\pg17\pgsql\bin'
$lab = Join-Path $root 'lab'
$owner = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
foreach ($directory in @($root,$lab,$bin)) {
    $item = Get-Item -LiteralPath $directory
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected directory link.' }
    $acl = Get-Acl -LiteralPath $directory
    if (($directory -eq $root) -and !$acl.AreAccessRulesProtected) { throw 'Private ACL required.' }
    foreach ($entry in $acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])) {
        if ($entry.IdentityReference.Value -notin @($owner,'S-1-5-18')) { throw 'Unexpected ACL principal.' }
    }
}
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
if ($root.StartsWith($repo+'\',[StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing in-repo lab.' }
$run = Join-Path $lab ('fixture-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $run
$archive = Join-Path $run 'fixture.dump.dpapi'
$check = Get-Content -Raw -LiteralPath (Join-Path $repo 'tests\restore-lab.sql')
$setup = Get-Content -Raw -LiteralPath (Join-Path $repo 'prototype\restore-fixture.sql')
$roles = 'create role p0_member nologin nobypassrls; create role p0_anon nologin nobypassrls;'
$crypto = [Security.Cryptography.ProtectedData]
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
function Invoke-LabArchiveTool([string]$Tool, [string[]]$Options, [byte[]]$Bytes) {
    $start = [Diagnostics.ProcessStartInfo]::new((Join-Path $bin "$Tool.exe"))
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    foreach ($option in $Options) { $start.ArgumentList.Add($option) }
    $proc = [Diagnostics.Process]::Start($start)
    $buffer = [IO.MemoryStream]::new()
    try {
        $errors = $proc.StandardError.ReadToEndAsync()
        $copy = $proc.StandardOutput.BaseStream.CopyToAsync($buffer)
        if ($Bytes) { $proc.StandardInput.BaseStream.Write($Bytes,0,$Bytes.Length) }
        $proc.StandardInput.Close()
        $proc.WaitForExit()
        $copy.GetAwaiter().GetResult() | Out-Null
        if ($proc.ExitCode -ne 0) { throw "$Tool failed: $($errors.Result)" }
        return ,$buffer.ToArray()
    } finally { $buffer.Dispose(); $proc.Dispose() }
}
function Invoke-LabSql([string]$Statement) {
    $result = & (Join-Path $bin 'psql.exe') @connection -X -qAt -v ON_ERROR_STOP=1 -c $Statement
    if ($LASTEXITCODE -ne 0) { throw 'Fixture SQL check failed.' }
    return $result
}
$previous = @{}
foreach ($key in [Environment]::GetEnvironmentVariables().Keys) {
    if ($key -like 'PG*') { $previous[$key]=[Environment]::GetEnvironmentVariable($key); [Environment]::SetEnvironmentVariable($key,$null) }
}
Push-Location -LiteralPath $run
try {
    foreach ($stage in 'source','restored') {
        $cluster = Join-Path $run $stage
        $port = Get-Random -Minimum 49152 -Maximum 64000
        $connection = @('-h','127.0.0.1','-p',"$port",'-U','p0_local','-d','postgres','-w')
        $secret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        $passwordFile = Join-Path $run ('init-' + [Guid]::NewGuid().ToString('N') + '.tmp')
        try {
            [IO.File]::WriteAllText($passwordFile,$secret)
            & (Join-Path $bin 'initdb.exe') -D $cluster -U p0_local "--pwfile=$passwordFile" -A scram-sha-256 -E UTF8 --locale=C | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'initdb failed.' }
        } finally {
            if (Test-Path -LiteralPath $passwordFile) { Remove-Item -LiteralPath $passwordFile }
        }
        $ctl = Join-Path $bin 'pg_ctl.exe'
        # Wait only for pg_ctl. A child server can keep the PowerShell output pipe open.
        $startup = [Diagnostics.ProcessStartInfo]::new($ctl)
        $startup.CreateNoWindow = $true
        $startup.UseShellExecute = $false
        foreach ($argValue in @('start','-D',$cluster,'-w','-t','30','-l',"$cluster.log",'-o',"-h 127.0.0.1 -p $port")) { $startup.ArgumentList.Add($argValue) }
        $launcher = [Diagnostics.Process]::Start($startup)
        try {
            $launcher.WaitForExit()
            if ($launcher.ExitCode -ne 0) { throw 'Local startup failed.' }
        } finally { $launcher.Dispose() }
        try {
            $env:PGPASSWORD = $secret
            $env:PGCONNECT_TIMEOUT = '5'
            $actual = Invoke-LabSql 'show data_directory'
            if ([IO.Path]::GetFullPath($actual) -ne $cluster -or (Invoke-LabSql 'show listen_addresses') -ne '127.0.0.1') { throw 'Wrong local target.' }
            if ((Invoke-LabSql "select count(*) from pg_namespace where nspname='foodday_lab'") -ne '0') { throw 'Fixture schema must be absent.' }
            Invoke-LabSql $roles
            if ($stage -eq 'source') {
                Invoke-LabSql $setup
                Invoke-LabSql $check
                $env:PGOPTIONS='-c default_transaction_read_only=on'
                $raw = Invoke-LabArchiveTool 'pg_dump' ($connection + @('-Fc','--schema=foodday_lab','--no-owner')) $null
                $env:PGOPTIONS=$null
                if ([Text.Encoding]::ASCII.GetString($raw,0,5) -ne 'PGDMP') { throw 'Invalid custom archive.' }
                $cipher = $crypto::Protect($raw,$null,$scope)
                [IO.File]::WriteAllBytes($archive,$cipher)
                $digest = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
                [IO.File]::WriteAllText("$archive.sha256",$digest)
                $tampered = $cipher.Clone()
                $tampered[20] = $tampered[20] -bxor 1
                try { $null = $crypto::Unprotect($tampered,$null,$scope); throw 'Corruption accepted.' }
                catch [Security.Cryptography.CryptographicException] { 'Tampered fixture rejected: PASS' }
                'Read-only local dump and DPAPI encryption: PASS'
            } else {
                if ((Get-FileHash -LiteralPath $archive).Hash -ne [IO.File]::ReadAllText("$archive.sha256")) { throw 'SHA256 mismatch.' }
                $decoded = $crypto::Unprotect([IO.File]::ReadAllBytes($archive),$null,$scope)
                $null = Invoke-LabArchiveTool 'pg_restore' ($connection + @('--single-transaction','--exit-on-error','--no-owner')) $decoded
                Invoke-LabSql $check
                'Fresh target, SHA256, pg_restore, grants, RLS, 2 rows, PK and rollback: PASS'
            }
        } finally {
            $env:PGPASSWORD=$null
            & $ctl stop -D $cluster -m fast -w -t 30 | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'Local stop failed.' }
            "$stage stopped: PASS"
        }
    }
} finally {
    Pop-Location
    foreach ($key in 'PGPASSWORD','PGOPTIONS','PGCONNECT_TIMEOUT') { [Environment]::SetEnvironmentVariable($key,$null) }
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
}
