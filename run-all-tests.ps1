# COS E2E Testing & Scalability Review Script
# Run this script to start the server and execute all tests

# Start the dev server in background
Start-Process cmd -ArgumentList '/c C:\Users\nilel\Projects\cos\start-server.bat' -WindowStyle Hidden
Start-Sleep -Seconds 20

# Verify server is running
$serverOk = $false
try {
    $r = Invoke-WebRequest -Uri http://localhost:3000 -ErrorAction Stop
    if ($r.StatusCode -eq 200) { $serverOk = $true }
} catch { }

if (-not $serverOk) {
    Write-Output "WARNING: Server not running. Running tests will fail."
    Write-Output "Please start the server manually: cd C:\Users\nilel\Projects\cos\apps\web && npx next dev"
}

# Run Playwright tests
Write-Output ""
Write-Output "=========================================="
Write-Output "RUNNING E2E PAGE COVERAGE TEST"
Write-Output "=========================================="
node C:\Users\nilel\.agents\skills\playwright\run.js C:\tmp\playwright-test-pages.js 2>&1

Write-Output ""
Write-Output "=========================================="
Write-Output "RUNNING E2E VISUAL & RESPONSIVE TEST"
Write-Output "=========================================="
node C:\Users\nilel\.agents\skills\playwright\run.js C:\tmp\playwright-test-visual.js 2>&1

Write-Output ""
Write-Output "=========================================="
Write-Output "RUNNING SCHEDULING RELIABILITY TEST"
Write-Output "=========================================="
node C:\Users\nilel\.agents\skills\playwright\run.js C:\tmp\playwright-test-scheduling.js 2>&1

Write-Output ""
Write-Output "=========================================="
Write-Output "E2E TESTING COMPLETE"
Write-Output "=========================================="

# Keep server running for manual testing
Write-Output ""
Write-Output "Server is still running. Press Ctrl+C to stop."
Read-Host
