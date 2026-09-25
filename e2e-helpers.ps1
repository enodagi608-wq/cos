# Start dev server
$proc = Start-Process cmd -ArgumentList '/c cd /d C:\Users\nilel\Projects\cos\apps\web && npx next dev' -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 15

# Verify server
try {
    $r = Invoke-WebRequest -Uri http://localhost:3000 -ErrorAction Stop
    Write-Output "SERVER_OK: $($r.StatusCode)"
} catch {
    Write-Output "SERVER_FAIL"
}
