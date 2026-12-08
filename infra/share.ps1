# Starts Anveshan on a permanent public link (Tailscale Funnel) so any phone/PC can use it while this laptop is on.
# Usage (repo root):  powershell -ExecutionPolicy Bypass -File infra/share.ps1 [-Build]
# Stop:               powershell -ExecutionPolicy Bypass -File infra/share.ps1 -Stop
param([switch]$Build, [switch]$Stop)
$ErrorActionPreference = "Stop"
$files = @("-f", "infra/compose.yml", "-f", "infra/compose.share.yml")
$ts = "C:\Program Files\Tailscale\tailscale.exe"
if (-not (Test-Path $ts)) { throw "Tailscale not installed. Get it from https://tailscale.com/download" }

if ($Stop) {
    & $ts funnel reset | Out-Null
    docker compose @files down
    Write-Host "Stopped. Link is offline." -ForegroundColor Yellow
    exit 0
}

$dns = ((& $ts status --json | ConvertFrom-Json).Self.DNSName).TrimEnd(".")
if (-not $dns) { throw "Tailscale is not logged in. Open the Tailscale app and sign in." }
$url = "https://$dns"
$env:SHARE_URL = $url

Write-Host "1/2 Starting app for $url (first time builds images, ~5-10 min)..."
$up = @("up", "-d", "--wait", "--remove-orphans")
if ($Build) { $up += "--build" }
docker compose @files @up
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }

Write-Host "2/2 Opening public link..."
& $ts funnel --bg http://127.0.0.1:8088
if ($LASTEXITCODE -ne 0) { throw "Funnel failed. If a login.tailscale.com link was printed above, open it, allow Funnel, then run this again." }

Write-Host ""
Write-Host "LIVE:  $url" -ForegroundColor Green
Write-Host "OAuth callbacks (set once, the link never changes):"
Write-Host "  GitHub: $url/login/oauth2/code/github"
Write-Host "  Google: $url/login/oauth2/code/google"
Set-Clipboard -Value $url
Write-Host "(link copied to clipboard)"
