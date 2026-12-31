@echo off
setlocal
set "IDE_DIR=%~dp0"
set "ROOT_DIR=%~1"

powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command ^
  "$ideDir = '%IDE_DIR%';" ^
  "$rootDir = '%ROOT_DIR%';" ^
  "$node = (Get-Command node -ErrorAction SilentlyContinue).Source;" ^
  "if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' };" ^
  "$port = 18420;" ^
  "$running = $false;" ^
  "try { $r = Invoke-WebRequest -Uri ('http://127.0.0.1:' + $port + '/api/info') -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { $running = $true } } catch {};" ^
  "if (-not $running) {" ^
  "  $argsList = @((Join-Path $ideDir 'server.js'), ('--port=' + $port), '--auto-exit');" ^
  "  if ($rootDir -ne '') { $argsList += ('--root=' + $rootDir) };" ^
  "  Start-Process -FilePath $node -ArgumentList $argsList -WindowStyle Hidden;" ^
  "  for ($i=0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 150; try { $r = Invoke-WebRequest -Uri ('http://127.0.0.1:' + $port + '/api/info') -TimeoutSec 1 -UseBasicParsing; if ($r.StatusCode -eq 200) { break } } catch {} }" ^
  "} elseif ($rootDir -ne '') {" ^
  "  try { Invoke-RestMethod -Uri ('http://127.0.0.1:' + $port + '/api/set-root') -Method Post -ContentType 'application/json' -Body (ConvertTo-Json @{ root = $rootDir }) | Out-Null } catch {}" ^
  "};" ^
  "$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe';" ^
  "if (-not (Test-Path $edge)) { $edge = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe' };" ^
  "$profileDir = Join-Path $env:LOCALAPPDATA 'AERO\studio-profile';" ^
  "Start-Process -FilePath $edge -ArgumentList @('--app=http://127.0.0.1:' + $port, '--user-data-dir=' + $profileDir, '--window-size=1440,900', '--class=AEROStudioIDE')"
