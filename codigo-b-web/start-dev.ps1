param(
    [string]$PythonExecutable = $env:CODIGO_B_PYTHON,
    [string]$NodeExecutable = $env:CODIGO_B_NODE
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backendDir = Join-Path $root 'backend'
$frontendDir = Join-Path $root 'frontend'
$stateDir = Join-Path $root '.dev'
$stateFile = Join-Path $stateDir 'processes.json'
New-Item -ItemType Directory -Path $stateDir -Force | Out-Null

if (!$PythonExecutable) {
    $PythonExecutable = (Get-Command python -ErrorAction Stop).Source
}
if (!$NodeExecutable) {
    $bundledNode = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe'
    $NodeExecutable = if (Test-Path -LiteralPath $bundledNode) { $bundledNode } else { (Get-Command node -ErrorAction Stop).Source }
}
& $PythonExecutable -c 'import fastapi, pydantic, uvicorn'
if ($LASTEXITCODE -ne 0) { throw 'Python must have the backend requirements installed.' }
$nodeVersion = & $NodeExecutable -p 'process.versions.node'
if ($LASTEXITCODE -ne 0 -or [version]$nodeVersion -lt [version]'22.12.0') { throw 'Use Node 22.12+ (Node 24 recommended).' }
$viteEntry = Join-Path $frontendDir 'node_modules\vite\bin\vite.js'
if (!(Test-Path -LiteralPath $viteEntry)) { throw 'Frontend dependencies are missing. Run npm ci in frontend first.' }

# Never kill stale PIDs: fail clearly if a previous instance or another app owns a port.
foreach ($port in @(8000, 5173)) {
    $probe = [System.Net.Sockets.TcpClient]::new()
    try {
        $connection = $probe.ConnectAsync('127.0.0.1', $port)
        if ($connection.Wait(300) -and $probe.Connected) {
            throw "Port $port is already in use. Stop the existing service before starting."
        }
    } catch [System.AggregateException] {
        # Connection refused means that the port is available.
    } finally { $probe.Dispose() }
}
$backendProcess = Start-Process -FilePath $PythonExecutable -WorkingDirectory $backendDir `
    -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000' `
    -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $stateDir 'backend.stdout.log') `
    -RedirectStandardError (Join-Path $stateDir 'backend.stderr.log')
try {
    $frontendProcess = Start-Process -FilePath $NodeExecutable -WorkingDirectory $frontendDir `
        -ArgumentList ('"' + $viteEntry + '"'), '--host', '127.0.0.1', '--port', '5173', '--strictPort' `
        -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $stateDir 'frontend.stdout.log') `
        -RedirectStandardError (Join-Path $stateDir 'frontend.stderr.log')
} catch {
    & taskkill.exe /PID $backendProcess.Id /T /F | Out-Null
    throw
}
@(
    [PSCustomObject]@{ name = 'backend'; pid = $backendProcess.Id; started = $backendProcess.StartTime.ToUniversalTime().ToString('o'); port = 8000 },
    [PSCustomObject]@{ name = 'frontend'; pid = $frontendProcess.Id; started = $frontendProcess.StartTime.ToUniversalTime().ToString('o'); port = 5173 }
) | ConvertTo-Json | Set-Content -LiteralPath $stateFile -Encoding UTF8
Write-Host "Backend: http://127.0.0.1:8000 (PID $($backendProcess.Id))"
Write-Host "Frontend: http://127.0.0.1:5173 (PID $($frontendProcess.Id))"
Write-Host 'Logs and process identities: .dev. Stop with .\stop-dev.ps1.'
