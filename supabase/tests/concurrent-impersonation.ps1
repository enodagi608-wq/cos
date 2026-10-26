$ErrorActionPreference = 'Stop'

if ($env:COS_TEST_DATABASE_DISPOSABLE -ne '1') {
  throw 'Set COS_TEST_DATABASE_DISPOSABLE=1 only for a disposable local database.'
}

if ([string]::IsNullOrWhiteSpace($env:COS_TEST_DATABASE_URL)) {
  throw 'Set COS_TEST_DATABASE_URL to the disposable local PostgreSQL connection string.'
}

$databaseUri = [Uri]$env:COS_TEST_DATABASE_URL
if ($databaseUri.Host -notin @('localhost', '127.0.0.1', '::1')) {
  throw 'Refusing to run: the database host must be localhost, 127.0.0.1, or ::1.'
}

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
  throw 'psql is required. No database connection was attempted.'
}

$env:PGDATABASE = $env:COS_TEST_DATABASE_URL

$adminId = [Guid]::NewGuid().ToString()
$adminAuthId = [Guid]::NewGuid().ToString()
$targetAId = [Guid]::NewGuid().ToString()
$targetAAuthId = [Guid]::NewGuid().ToString()
$targetBId = [Guid]::NewGuid().ToString()
$targetBAuthId = [Guid]::NewGuid().ToString()
$clinicId = [Guid]::NewGuid().ToString()
$suffix = [Guid]::NewGuid().ToString('N')

function Invoke-TestSql([string]$Sql) {
  & psql -X -v ON_ERROR_STOP=1 --command $Sql
  if ($LASTEXITCODE -ne 0) {
    throw "psql failed with exit code $LASTEXITCODE"
  }
}

$setupSql = @"
INSERT INTO public.users (id, email, display_name) VALUES
('$adminId', 'concurrency-admin-$suffix@example.test', 'Concurrency Admin'),
('$targetAId', 'concurrency-target-a-$suffix@example.test', 'Concurrency Target A'),
('$targetBId', 'concurrency-target-b-$suffix@example.test', 'Concurrency Target B');
UPDATE public.users SET auth_uid = '$adminAuthId' WHERE id = '$adminId';
UPDATE public.users SET auth_uid = '$targetAAuthId' WHERE id = '$targetAId';
UPDATE public.users SET auth_uid = '$targetBAuthId' WHERE id = '$targetBId';
INSERT INTO public.clinics (id, name, slug)
VALUES ('$clinicId', 'Concurrency Test Clinic', 'concurrency-$suffix');
INSERT INTO public.clinic_users (clinic_id, user_id, role, is_owner, status) VALUES
('$clinicId', '$adminId', 'support', FALSE, 'active'),
('$clinicId', '$targetAId', 'owner', TRUE, 'active'),
('$clinicId', '$targetBId', 'owner', TRUE, 'active');
"@
Invoke-TestSql $setupSql

$jobs = @(
  Start-Job -ArgumentList $adminAuthId, $targetAId -ScriptBlock {
    param($AuthId, $Target)
    $claims = '{"sub":"' + $AuthId + '","role":"authenticated"}'
    $sql = "BEGIN; SELECT set_config('request.jwt.claims', '$claims', TRUE); SELECT pg_catalog.pg_sleep(1); SET LOCAL ROLE authenticated; SELECT public.manage_impersonation('start', '$Target'::UUID, NULL, 'concurrent uniqueness test'); COMMIT;"
    $output = & psql -X -v ON_ERROR_STOP=1 --command $sql 2>&1
    [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = ($output -join "`n") }
  }
  Start-Job -ArgumentList $adminAuthId, $targetBId -ScriptBlock {
    param($AuthId, $Target)
    $claims = '{"sub":"' + $AuthId + '","role":"authenticated"}'
    $sql = "BEGIN; SELECT set_config('request.jwt.claims', '$claims', TRUE); SELECT pg_catalog.pg_sleep(1); SET LOCAL ROLE authenticated; SELECT public.manage_impersonation('start', '$Target'::UUID, NULL, 'concurrent uniqueness test'); COMMIT;"
    $output = & psql -X -v ON_ERROR_STOP=1 --command $sql 2>&1
    [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = ($output -join "`n") }
  }
)

try {
  $jobs | Wait-Job | Out-Null
  $results = @($jobs | Receive-Job -Keep)
  $exitCodes = @($results | ForEach-Object { $_.ExitCode })
  $successCount = @($exitCodes | Where-Object { $_ -eq 0 }).Count
  $conflictCount = @($results | Where-Object {
    $_.ExitCode -ne 0 -and $_.Output -match 'duplicate key value violates unique constraint.*impersonation_sessions_one_active_per_admin_idx'
  }).Count

  if ($successCount -ne 1 -or $conflictCount -ne 1) {
    throw "Expected one success and one unique-index conflict; observed $successCount successes and $conflictCount expected conflicts. Exit codes: $($exitCodes -join ', ')."
  }

  Write-Output 'PASS: exactly one concurrent impersonation session insert succeeded.'
} finally {
  $jobs | Remove-Job -Force -ErrorAction SilentlyContinue
  $cleanupSql = @"
DELETE FROM public.impersonation_sessions WHERE admin_user_id = '$adminId';
DELETE FROM public.data_access_logs WHERE user_id = '$adminId';
DELETE FROM public.platform_events WHERE actor_id = '$adminId' OR clinic_id = '$clinicId';
DELETE FROM public.clinic_users WHERE clinic_id = '$clinicId';
DELETE FROM public.clinics WHERE id = '$clinicId';
DELETE FROM public.users WHERE id IN ('$adminId', '$targetAId', '$targetBId');
"@
  Invoke-TestSql $cleanupSql
}