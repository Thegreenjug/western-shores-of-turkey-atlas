$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8000
while ($port -le 8010) {
    $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if (-not $listener) { break }
    $port++
}
if ($port -gt 8010) { throw 'No free port found from 8000 through 8010.' }

$process = Start-Process -FilePath 'python' -ArgumentList '-m', 'http.server', $port, '--directory', $root -PassThru -WindowStyle Hidden
$url = "http://127.0.0.1:$port/"
Start-Sleep -Milliseconds 700
Start-Process $url
Write-Host "Western Shores atlas: $url"
Write-Host "Server process id: $($process.Id)"
Write-Host "Stop it later with: Stop-Process -Id $($process.Id)"
