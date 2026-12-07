# Start everything for a live khutbah on this computer: the accurate recogniser, the khutbah
# server, and (if installed) a public address so phones anywhere can join.
#   Right-click > Run with PowerShell, or:  powershell -ExecutionPolicy Bypass -File start-live.ps1
# Each part opens in its own window; close a window to stop that part.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$app = Join-Path $root 'app'
$python = Join-Path $root 'scripts\bench-asr\.venv\Scripts\python.exe'

function Test-Up($url) {
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 $url | Out-Null; return $true } catch { return $false }
}
function Wait-Up($url, $name, $seconds) {
  $t = Get-Date
  while (-not (Test-Up $url)) {
    if (((Get-Date) - $t).TotalSeconds -gt $seconds) { Write-Host "  $name did not start: look at its window." -ForegroundColor Red; return $false }
    Start-Sleep -Seconds 2
  }
  Write-Host "  $name is ready." -ForegroundColor Green
  return $true
}

Write-Host '1/3 Accurate recogniser (port 8089)'
if (Test-Up 'http://127.0.0.1:8089/health') { Write-Host '  already running.' -ForegroundColor Green }
elseif (-not (Test-Path $python)) { Write-Host "  Python not found at $python; live khutbahs will use the browser's words only." -ForegroundColor Yellow }
else {
  Start-Process -FilePath $python -ArgumentList (Join-Path $app 'asr\cohere_server.py') -WorkingDirectory $app -WindowStyle Minimized
  Wait-Up 'http://127.0.0.1:8089/health' 'Recogniser' 400 | Out-Null
}

Write-Host '2/3 Khutbah server (port 4000)'
if (Test-Up 'http://127.0.0.1:4000/api/capabilities') { Write-Host '  already running.' -ForegroundColor Green }
else {
  Start-Process -FilePath 'node' -ArgumentList 'index.mjs' -WorkingDirectory (Join-Path $app 'server') -WindowStyle Minimized
  Wait-Up 'http://127.0.0.1:4000/api/capabilities' 'Server' 90 | Out-Null
}

Write-Host '3/3 Public address'
if (Get-Command tailscale -ErrorAction SilentlyContinue) {
  # Tailscale Funnel: the same https address every time (https://<computer>.<tailnet>.ts.net).
  tailscale funnel --bg 4000
  tailscale funnel status
}
elseif (Get-Command cloudflared -ErrorAction SilentlyContinue) {
  # Cloudflare quick tunnel: a new https://....trycloudflare.com address each time (shown in its window).
  Start-Process -FilePath 'cloudflared' -ArgumentList 'tunnel', '--url', 'http://localhost:4000'
  Write-Host '  The address is in the cloudflared window (https://....trycloudflare.com).'
}
else {
  Write-Host '  No tunnel installed: only this computer and the same Wi-Fi can join.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'Imam console: http://localhost:8081/console (run "npx expo start" in app/ first).'
Write-Host 'Listeners: https://khutbah-green.vercel.app once Vercel has EXPO_PUBLIC_API_URL set to the public address above.'
Write-Host 'Keep this computer on and online until the khutbah ends.'
