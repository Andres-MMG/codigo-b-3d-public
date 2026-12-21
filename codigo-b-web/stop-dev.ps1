$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$stateFile = Join-Path (Join-Path $root '.dev') 'processes.json'
if (!(Test-Path -LiteralPath $stateFile)) {
    Write-Host 'No tracked services.'
    exit 0
}
$processes = Get-Content -LiteralPath $stateFile | ConvertFrom-Json
foreach ($entry in $processes) {
    $process = Get-Process -Id $entry.pid -ErrorAction SilentlyContinue
    if (!$process) { continue }
    if (!$entry.started -or $process.StartTime.ToUniversalTime().ToString('o') -ne $entry.started) {
        Write-Warning "Refusing to stop unverified or reused PID $($entry.pid)."
        continue
    }
    # Windows virtualenv launchers may own the actual Python server as a child.
    & taskkill.exe /PID $entry.pid /T /F | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not stop process tree $($entry.pid)." }
    Write-Host "Stopped $($entry.name) (PID $($entry.pid))."
}
Remove-Item -LiteralPath $stateFile -ErrorAction SilentlyContinue
