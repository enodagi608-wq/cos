# Start Next.js dev server in background
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = "cmd.exe"
$psi.Arguments = '/c "cd /d C:\Users\nilel\Projects\cos\apps\web && npx next dev"'
$psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
$p = [System.Diagnostics.Process]::Start($psi)
Start-Sleep -Seconds 15

# Check if server is running
try {
    $r = Invoke-WebRequest -Uri http://localhost:3000 -ErrorAction Stop
    Write-Output "Server status: $($r.StatusCode)"
} catch {
    Write-Output "Server not ready: $_"
}
