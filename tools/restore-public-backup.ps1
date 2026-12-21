#Requires -Version 7.4
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$BackupDirectory,
    [string]$RecoveryRoot = '',
    [string]$ClientRoot = '',
    [int]$Port = 0
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Get-FullPath([string]$Path) { [IO.Path]::GetFullPath($Path) }
function Assert-UnderRoot([string]$Path, [string]$AllowedRoot, [string]$Label) {
    $value = (Get-FullPath $Path).TrimEnd('\') + '\'
    $allowed = (Get-FullPath $AllowedRoot).TrimEnd('\') + '\'
    if (!$value.StartsWith($allowed, [StringComparison]::OrdinalIgnoreCase)) { throw "Refusing $Label outside $AllowedRoot`: $Path" }
}
function Get-FreePort {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    try { ([Net.IPEndPoint]$listener.LocalEndpoint).Port } finally { $listener.Stop() }
}
function Invoke-Logged([string]$FilePath, [string[]]$Arguments, [string]$LogPath, [string]$Label) {
    $output = @(& $FilePath @Arguments 2>&1)
    $exitCode = $LASTEXITCODE
    $output | Set-Content -LiteralPath $LogPath -Encoding UTF8
    if ($exitCode -ne 0) { throw "$Label failed with exit code $exitCode. See $LogPath" }
    $output
}
function Invoke-LocalSql([string]$Database, [string]$Sql, [string]$LogName) {
    $log = Join-Path $run $LogName
    $args = @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$Database", '--no-password', '-X', '-v', 'ON_ERROR_STOP=1', '-qAt', '--command', $Sql)
    $output = @(& $psql @args 2>&1)
    $exitCode = $LASTEXITCODE
    $output | Set-Content -LiteralPath $log -Encoding UTF8
    if ($exitCode -ne 0) { throw "Local SQL failed. See $log" }
    $output
}
function Invoke-ExpectedLocalFailure([string]$Database, [string]$Sql, [string]$LogName) {
    $log = Join-Path $run $LogName
    $args = @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$Database", '--no-password', '-X', '-v', 'ON_ERROR_STOP=1', '-qAt', '--command', $Sql)
    $output = @(& $psql @args 2>&1)
    $exitCode = $LASTEXITCODE
    $output | Set-Content -LiteralPath $log -Encoding UTF8
    if ($exitCode -eq 0) { throw "Expected failure was accepted. See $log" }
    $output
}
function Start-LocalServer {
    $info = [Diagnostics.ProcessStartInfo]::new($pgCtl)
    $info.CreateNoWindow = $true
    $info.UseShellExecute = $false
    foreach ($arg in @('start', '-D', $cluster, '-w', '-t', '45', '-l', $serverLog, '-o', "-h 127.0.0.1 -p $Port")) { $info.ArgumentList.Add($arg) }
    $process = [Diagnostics.Process]::Start($info)
    try { $process.WaitForExit(); if ($process.ExitCode -ne 0) { throw "pg_ctl start failed. See $serverLog" } }
    finally { $process.Dispose() }
}
function Stop-LocalServer {
    if (!$script:serverStarted) { return }
    & $pgCtl stop -D $cluster -m fast -w -t 45 2>&1 | Set-Content -LiteralPath (Join-Path $run 'stop.log') -Encoding UTF8
    if ($LASTEXITCODE -ne 0) { throw "pg_ctl stop failed. See $(Join-Path $run 'stop.log')" }
    $script:serverStarted = $false
}

$repo = Get-FullPath (Join-Path $PSScriptRoot '..')
$support = Join-Path $repo '本地支持资料'
$backupRoot = Join-Path $support '数据库备份'
if ([string]::IsNullOrWhiteSpace($RecoveryRoot)) { $RecoveryRoot = Join-Path $support '数据库恢复' }
if ([string]::IsNullOrWhiteSpace($ClientRoot)) { $ClientRoot = Join-Path $support '开发工具\PostgreSQL\FoodDay-Tools' }
$backup = Get-FullPath $BackupDirectory
$recoveryRoot = Get-FullPath $RecoveryRoot
if ($backup.StartsWith($repo + '\', [StringComparison]::OrdinalIgnoreCase)) { Assert-UnderRoot $backup $backupRoot 'backup directory' }
Assert-UnderRoot $recoveryRoot (Join-Path $support '数据库恢复') 'recovery root'
if (!(Test-Path -LiteralPath $backup)) { throw "Backup directory not found: $backup" }
if (!(Test-Path -LiteralPath $ClientRoot)) { throw "Client directory not found: $ClientRoot" }
foreach ($name in @('public_schema.dump', 'public_data.dump', 'manifest.sha256.txt')) {
    if (!(Test-Path -LiteralPath (Join-Path $backup $name))) { throw "Missing backup file: $name" }
}

$pgRestore = Join-Path $ClientRoot 'pg_restore.exe'
$pgCtl = Join-Path $ClientRoot 'pg_ctl.exe'
$initDb = Join-Path $ClientRoot 'initdb.exe'
$psql = Join-Path $ClientRoot 'psql.exe'
foreach ($tool in @($pgRestore, $pgCtl, $initDb, $psql)) { if (!(Test-Path -LiteralPath $tool)) { throw "Missing PostgreSQL tool: $tool" } }

foreach ($line in Get-Content -LiteralPath (Join-Path $backup 'manifest.sha256.txt')) {
    if ([string]::IsNullOrWhiteSpace($line)) { continue }
    $parts = $line -split '\s{2,}', 2
    if ($parts.Count -ne 2) { throw 'Malformed SHA-256 manifest.' }
    $actual = (Get-FileHash -LiteralPath $parts[1].Trim() -Algorithm SHA256).Hash
    if ($actual -ne $parts[0].Trim()) { throw "SHA-256 mismatch: $($parts[1].Trim())" }
}
$schemaList = @(& $pgRestore --list (Join-Path $backup 'public_schema.dump') 2>&1)
if ($LASTEXITCODE -ne 0) { throw 'Schema archive is not readable.' }
$dataList = @(& $pgRestore --list (Join-Path $backup 'public_data.dump') 2>&1)
if ($LASTEXITCODE -ne 0) { throw 'Data archive is not readable.' }
$schemaText = $schemaList -join "`n"
if ($schemaText -notmatch 'TABLE public user_settings') { throw 'user_settings table is missing from archive.' }
if ($schemaText -notmatch 'FUNCTION public foodday_settings_revision\(\)') { throw 'Revision function is missing from archive.' }
if ($schemaText -notmatch 'TRIGGER public user_settings settings_revision') { throw 'Revision trigger is missing from archive.' }
if ($schemaText -notmatch 'POLICY public user_settings own_settings') { throw 'own_settings policy is missing from archive.' }
if ($schemaText -notmatch 'ROW SECURITY public user_settings') { throw 'RLS marker is missing from archive.' }
if (($dataList -join "`n") -notmatch 'TABLE DATA public user_settings') { throw 'user_settings data is missing from archive.' }

New-Item -ItemType Directory -Path $recoveryRoot -Force | Out-Null
$run = Join-Path $recoveryRoot ('restore-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $run -Force | Out-Null
$cluster = Join-Path $run 'cluster'
$serverLog = Join-Path $run 'postgres.log'
$database = 'foodday_restore'
if ($Port -eq 0) { $Port = Get-FreePort }
if ($Port -lt 1024 -or $Port -gt 65535) { throw "Invalid local port: $Port" }
$randomBytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Fill($randomBytes)
$localPassword = [Convert]::ToBase64String($randomBytes)
$passwordFile = Join-Path $run 'initdb-password.tmp'
$script:serverStarted = $false
$previous = @{}
foreach ($key in @('PGPASSWORD', 'PGSSLMODE', 'PGOPTIONS', 'PGCONNECT_TIMEOUT')) {
    $previous[$key] = [Environment]::GetEnvironmentVariable($key)
    Remove-Item -LiteralPath ("Env:$key") -ErrorAction SilentlyContinue
}

try {
    New-Item -ItemType Directory -Path $cluster -Force | Out-Null
    [IO.File]::WriteAllText($passwordFile, $localPassword, [Text.UTF8Encoding]::new($false))
    & $initDb -D $cluster -U postgres "--pwfile=$passwordFile" -A scram-sha-256 -E UTF8 --locale=C 2>&1 | Set-Content -LiteralPath (Join-Path $run 'initdb.log') -Encoding UTF8
    if ($LASTEXITCODE -ne 0) { throw "initdb failed. See $(Join-Path $run 'initdb.log')" }
    Remove-Item -LiteralPath $passwordFile -Force -ErrorAction SilentlyContinue
    Start-LocalServer
    $script:serverStarted = $true
    $env:PGPASSWORD = $localPassword
    $env:PGCONNECT_TIMEOUT = '5'

    $targetInfo = Invoke-LocalSql 'postgres' "select current_database(), current_user, version(), inet_server_addr(), inet_server_port(), current_setting('listen_addresses');" 'target-info.log'
    if (($targetInfo -join ' ') -notmatch '127\.0\.0\.1') { throw 'Local target address verification failed.' }
    Invoke-LocalSql 'postgres' "create database $database;" 'create-database.log' | Out-Null
    Invoke-LocalSql $database 'CREATE SCHEMA IF NOT EXISTS auth;' 'compat-schema.log' | Out-Null
    Invoke-LocalSql $database 'CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);' 'compat-users.log' | Out-Null
    Invoke-LocalSql $database 'CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting(''request.jwt.claim.sub'', true), '''')::uuid; $$;' 'compat-uid.log' | Out-Null
    Invoke-LocalSql $database 'DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=''anon'') THEN CREATE ROLE anon NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=''authenticated'') THEN CREATE ROLE authenticated NOLOGIN; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=''service_role'') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=''supabase_admin'') THEN CREATE ROLE supabase_admin NOLOGIN; END IF; END $$;' 'compat-roles.log' | Out-Null

    Invoke-LocalSql $database 'DROP SCHEMA public CASCADE;' 'reset-public.log' | Out-Null
    $schemaArchive = Join-Path $backup 'public_schema.dump'
    $dataArchive = Join-Path $backup 'public_data.dump'
    Invoke-Logged $pgRestore @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$database", '--no-password', '--section=pre-data', '--no-owner', '--exit-on-error', '--single-transaction', $schemaArchive) (Join-Path $run 'restore-pre-data.log') 'Restore pre-data' | Out-Null
    Invoke-Logged $pgRestore @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$database", '--no-password', '--no-owner', '--exit-on-error', '--single-transaction', $dataArchive) (Join-Path $run 'restore-data.log') 'Restore data' | Out-Null
    Invoke-LocalSql $database 'INSERT INTO auth.users (id) SELECT DISTINCT owner_id FROM public.user_settings WHERE owner_id IS NOT NULL ON CONFLICT (id) DO NOTHING;' 'compat-owner-seed.log' | Out-Null
    Invoke-Logged $pgRestore @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$database", '--no-password', '--section=post-data', '--no-owner', '--exit-on-error', '--single-transaction', $schemaArchive) (Join-Path $run 'restore-post-data.log') 'Restore post-data' | Out-Null

    $summarySql = 'SELECT json_build_object(''table_exists'', to_regclass(''public.user_settings'') IS NOT NULL, ''column_count'', (SELECT count(*) FROM information_schema.columns WHERE table_schema=''public'' AND table_name=''user_settings''), ''row_count'', (SELECT count(*) FROM public.user_settings), ''owner_count'', (SELECT count(DISTINCT owner_id) FROM public.user_settings), ''version_min'', (SELECT min(version) FROM public.user_settings), ''version_max'', (SELECT max(version) FROM public.user_settings), ''pk_count'', (SELECT count(*) FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname=''public'' AND t.relname=''user_settings'' AND c.contype=''p''), ''fk_count'', (SELECT count(*) FROM pg_constraint c JOIN pg_class t ON t.oid=c.conrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname=''public'' AND t.relname=''user_settings'' AND c.contype=''f''), ''index_count'', (SELECT count(*) FROM pg_indexes WHERE schemaname=''public'' AND tablename=''user_settings''), ''function_exists'', to_regprocedure(''public.foodday_settings_revision()'') IS NOT NULL, ''trigger_exists'', (SELECT count(*) > 0 FROM pg_trigger tr JOIN pg_class t ON t.oid=tr.tgrelid JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname=''public'' AND t.relname=''user_settings'' AND tr.tgname=''settings_revision'' AND NOT tr.tgisinternal), ''rls_enabled'', (SELECT relrowsecurity FROM pg_class WHERE oid=''public.user_settings''::regclass), ''force_rls_enabled'', (SELECT relforcerowsecurity FROM pg_class WHERE oid=''public.user_settings''::regclass), ''policy_count'', (SELECT count(*) FROM pg_policies WHERE schemaname=''public'' AND tablename=''user_settings''), ''authenticated_delete'', has_table_privilege(''authenticated'',''public.user_settings'',''DELETE''), ''authenticated_owner_update'', has_column_privilege(''authenticated'',''public.user_settings'',''owner_id'',''UPDATE''), ''authenticated_version_update'', has_column_privilege(''authenticated'',''public.user_settings'',''version'',''UPDATE''), ''authenticated_created_update'', has_column_privilege(''authenticated'',''public.user_settings'',''created_at'',''UPDATE''), ''authenticated_updated_update'', has_column_privilege(''authenticated'',''public.user_settings'',''updated_at'',''UPDATE''))::text;'
    $summary = Invoke-LocalSql $database $summarySql 'structure-summary.log'
    $summary | Set-Content -LiteralPath (Join-Path $run 'structure-summary.json') -Encoding UTF8

    $ownerA = '11111111-1111-4111-8111-111111111111'
    $ownerB = '22222222-2222-4222-8222-222222222222'
    $ownerC = '33333333-3333-4333-8333-333333333333'
    Invoke-LocalSql $database "INSERT INTO auth.users (id) VALUES ('$ownerA'), ('$ownerB'), ('$ownerC'), ('44444444-4444-4444-8444-444444444444') ON CONFLICT (id) DO NOTHING;" 'synthetic-auth-seed.log' | Out-Null
    $insertA = "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerA', true); INSERT INTO public.user_settings (owner_id, default_people, appetite) VALUES ('$ownerA', 2, 100); COMMIT;"
    $insertB = "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerB', true); INSERT INTO public.user_settings (owner_id, default_people, appetite) VALUES ('$ownerB', 3, 100); COMMIT;"
    Invoke-LocalSql $database $insertA 'synthetic-a-insert.log' | Out-Null
    Invoke-LocalSql $database $insertB 'synthetic-b-insert.log' | Out-Null
    $readA = Invoke-LocalSql $database "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerA', true); SELECT count(*) FROM public.user_settings; ROLLBACK;" 'rls-read-a.log'
    if (($readA -join "`n") -notmatch '(?m)^1$') { throw 'RLS isolation failed for synthetic user A.' }
    $readB = Invoke-LocalSql $database "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerB', true); SELECT count(*) FROM public.user_settings; ROLLBACK;" 'rls-read-b.log'
    if (($readB -join "`n") -notmatch '(?m)^1$') { throw 'RLS isolation failed for synthetic user B.' }
    $forged = Invoke-ExpectedLocalFailure $database "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerA', true); INSERT INTO public.user_settings (owner_id, default_people, appetite) VALUES ('$ownerC', 2, 100); ROLLBACK;" 'rls-forged-insert.log'
    if (($forged -join "`n") -notmatch '42501|row-level security|permission denied') { throw 'Forged insert failed for an unexpected reason.' }
    $protected = Invoke-ExpectedLocalFailure $database "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$ownerA', true); UPDATE public.user_settings SET version=99 WHERE owner_id='$ownerA'; ROLLBACK;" 'column-protection.log'
    if (($protected -join "`n") -notmatch '42501|permission denied') { throw 'System-column protection failed for an unexpected reason.' }

    $concurrencyOwner = '44444444-4444-4444-8444-444444444444'
    Invoke-LocalSql $database "BEGIN; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '$concurrencyOwner', true); INSERT INTO public.user_settings (owner_id, default_people, appetite) VALUES ('$concurrencyOwner', 2, 100); COMMIT;" 'concurrency-seed.log' | Out-Null
    $sql1 = Join-Path $run 'concurrency-session-1.sql'
    $sql2 = Join-Path $run 'concurrency-session-2.sql'
    @('BEGIN;', 'SET LOCAL ROLE authenticated;', "SELECT set_config('request.jwt.claim.sub', '$concurrencyOwner', true);", "UPDATE public.user_settings SET default_people=4 WHERE owner_id='$concurrencyOwner' AND version=1 RETURNING version;", 'SELECT pg_sleep(2);', 'COMMIT;') | Set-Content -LiteralPath $sql1 -Encoding UTF8
    @('BEGIN;', 'SET LOCAL ROLE authenticated;', "SELECT set_config('request.jwt.claim.sub', '$concurrencyOwner', true);", "UPDATE public.user_settings SET default_people=5 WHERE owner_id='$concurrencyOwner' AND version=1 RETURNING version;", 'COMMIT;') | Set-Content -LiteralPath $sql2 -Encoding UTF8
    $out1 = Join-Path $run 'concurrency-session-1.out'
    $out2 = Join-Path $run 'concurrency-session-2.out'
    $p1Info = [Diagnostics.ProcessStartInfo]::new($psql)
    $p1Info.UseShellExecute = $false; $p1Info.CreateNoWindow = $true; $p1Info.RedirectStandardOutput = $true; $p1Info.RedirectStandardError = $true
    foreach ($arg in @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$database", '--no-password', '-X', '-v', 'ON_ERROR_STOP=1', '--file', $sql1)) { $p1Info.ArgumentList.Add($arg) }
    $p1 = [Diagnostics.Process]::Start($p1Info)
    Start-Sleep -Milliseconds 500
    $p2Info = [Diagnostics.ProcessStartInfo]::new($psql)
    $p2Info.UseShellExecute = $false; $p2Info.CreateNoWindow = $true; $p2Info.RedirectStandardOutput = $true; $p2Info.RedirectStandardError = $true
    foreach ($arg in @('--host=127.0.0.1', "--port=$Port", '--username=postgres', "--dbname=$database", '--no-password', '-X', '-v', 'ON_ERROR_STOP=1', '--file', $sql2)) { $p2Info.ArgumentList.Add($arg) }
    $p2 = [Diagnostics.Process]::Start($p2Info)
    $p1.WaitForExit(); $p2.WaitForExit()
    @($p1.StandardOutput.ReadToEnd(), $p1.StandardError.ReadToEnd()) | Set-Content -LiteralPath $out1 -Encoding UTF8
    @($p2.StandardOutput.ReadToEnd(), $p2.StandardError.ReadToEnd()) | Set-Content -LiteralPath $out2 -Encoding UTF8
    if ($p1.ExitCode -ne 0 -or $p2.ExitCode -ne 0) { throw 'Concurrent local sessions failed.' }
    $winner = Invoke-LocalSql $database "SELECT count(*) FROM public.user_settings WHERE owner_id='$concurrencyOwner' AND default_people=4;" 'concurrency-check.log'
    if (($winner -join '').Trim() -ne '1') { throw 'Concurrent optimistic update check failed.' }

    $finalSummary = Invoke-LocalSql $database $summarySql 'final-summary.log'
    $finalSummary | Set-Content -LiteralPath (Join-Path $run 'final-summary.json') -Encoding UTF8
    @("backup_directory=$backup", "recovery_directory=$run", 'target_host=127.0.0.1', "target_port=$Port", "target_database=$database", 'auth_recovery=false; synthetic auth compatibility only', 'storage_recovery=false; not included in public schema restore', 'result=PASS for public-schema isolated restore and local synthetic checks') | Set-Content -LiteralPath (Join-Path $run 'recovery-result.txt') -Encoding UTF8
    Write-Output "Recovery directory: $run"
    Write-Output 'Public-schema isolated restore and local synthetic checks: PASS'
    Write-Output 'Auth and Storage managed-service recovery: NOT RUN / DEFERRED'
}
finally {
    Remove-Item -LiteralPath $passwordFile -Force -ErrorAction SilentlyContinue
    try { Stop-LocalServer } catch { Write-Error $_ }
    foreach ($key in @('PGPASSWORD', 'PGSSLMODE', 'PGOPTIONS', 'PGCONNECT_TIMEOUT')) {
        if ($null -eq $previous[$key]) {
            Remove-Item -LiteralPath ("Env:$key") -ErrorAction SilentlyContinue
        } else {
            Set-Item -LiteralPath ("Env:$key") -Value $previous[$key]
        }
    }
}








