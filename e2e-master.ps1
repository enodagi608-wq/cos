# Start server in background
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "cmd.exe"
$psi.Arguments = '/c cd /d C:\Users\nilel\Projects\cos\apps\web && npx next dev'
$psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
$p = [System.Diagnostics.Process]::Start($psi)

Write-Output "Server starting... PID: $($p.Id)"
Start-Sleep -Seconds 15

# Verify server
try {
    $r = Invoke-WebRequest -Uri http://localhost:3000 -ErrorAction Stop
    Write-Output "Server is UP (Status: $($r.StatusCode))"
} catch {
    Write-Output "Server is NOT responding"
}

# Run Playwright tests
Write-Output ""
Write-Output "=== RUNNING E2E TESTS ==="

$testScripts = @(
    "C:\tmp\playwright-test-pages.js",
    "C:\tmp\playwright-test-visual.js",
    "C:\tmp\playwright-test-scheduling.js"
)

foreach ($script in $testScripts) {
    Write-Output ""
    Write-Output "Running: $script"
    & "node" "C:\Users\nilel\.agents\skills\playwright\run.js" $script
}

Write-Output ""
Write-Output "=== ALL TESTS COMPLETE ==="
