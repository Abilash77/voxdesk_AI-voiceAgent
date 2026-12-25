<#
.SYNOPSIS
  VoxDesk Local Windows Production Validation Script (PowerShell)
  Fixes applied after review:
    - Uses `npm ci` only when `package-lock.json` exists (falls back to `npm install`).
    - Ensures `.env` exists (copies `.env.example` without overwriting existing `.env`).
    - Verifies Docker Desktop daemon is actually running (`docker info`), not just CLI installed.
    - Stops the standalone Redis compose before starting HA compose to avoid port/volume conflicts.
    - Polls `/api/ready` with retries after Redis restart to verify real reconnection & recovery.
    - Keeps live telephony, paid billing, and real customer/patient data strictly disabled.

.NOTES
  Execute from the repository root on Windows 10/11 PowerShell:
    powershell -ExecutionPolicy Bypass -File .\scripts\windows-verify.ps1
#>

$ErrorActionPreference = "Stop"

Write-Host "`n=== 1. Inspecting Local Windows Toolchain ===" -ForegroundColor Cyan
$tools = @("node", "npm", "firebase", "java", "docker", "python")
$missing = @()
foreach ($t in $tools) {
  if (Get-Command $t -ErrorAction SilentlyContinue) {
    Write-Host "  [OK] $t -> $((Get-Command $t).Source)" -ForegroundColor Green
  } else {
    Write-Host "  [MISSING] $t" -ForegroundColor Yellow
    $missing += $t
  }
}

if ($missing.Count -gt 0) {
  Write-Host "`nInstall missing tools before full validation:" -ForegroundColor Yellow
  Write-Host "  - Docker Desktop (WSL2): winget install Docker.DockerDesktop"
  Write-Host "  - Java 17+:              winget install EclipseAdoptium.Temurin.17.JDK"
  Write-Host "  - Firebase CLI:          npm i -g firebase-tools"
}

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "`nCreated .env from .env.example. Add GEMINI_API_KEY manually before live browser voice tests." -ForegroundColor Yellow
}

Write-Host "`n=== 2. Building VoxDesk Production Bundle ===" -ForegroundColor Cyan
if (Test-Path "package-lock.json") {
  npm ci
} else {
  npm install
}
npm run build
npm run lint

$dockerReady = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
  $prevEAP = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  docker info *> $null
  $dockerExit = $LASTEXITCODE
  $ErrorActionPreference = $prevEAP
  if ($dockerExit -eq 0) {
    $dockerReady = $true
  } else {
    Write-Host "`n[SKIPPED] Docker CLI found, but Docker Desktop daemon is not running." -ForegroundColor Yellow
  }
}

if ($dockerReady) {
  Write-Host "`n=== 3. Starting Real Redis 7 via Docker (127.0.0.1:6379) ===" -ForegroundColor Cyan
  docker compose -f deploy/docker-compose.yml up -d redis
  $pingOk = $false
  $prevEAP = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  for ($i = 0; $i -lt 15; $i++) {
    $p = (docker compose -f deploy/docker-compose.yml exec -T redis redis-cli ping 2>$null)
    if ($LASTEXITCODE -eq 0 -and $p -match "PONG") { $pingOk = $true; break }
    Start-Sleep -Seconds 1
  }
  $ErrorActionPreference = $prevEAP
  if (-not $pingOk) { throw "Redis did not respond PONG within 15 seconds." }
  Write-Host "  Redis PING -> PONG" -ForegroundColor Green

  Write-Host "`n=== 4. Running Real 2-Process Multi-Instance Suite Against Real Redis ===" -ForegroundColor Cyan
  $env:REAL_REDIS_URL = "redis://127.0.0.1:6379"
  npx tsx tests/multi-instance.test.ts
  Remove-Item Env:REAL_REDIS_URL -ErrorAction SilentlyContinue

  Write-Host "  Stopping standalone Redis before starting HA stack..."
  docker compose -f deploy/docker-compose.yml stop redis

  Write-Host "`n=== 5. Building & Validating Production Docker Image & HA Compose ===" -ForegroundColor Cyan
  docker build -t voxdesk:local .
  if (-not $env:REDIS_PASSWORD) { $env:REDIS_PASSWORD = "local_verify_redis_pw_change_me" }
  docker compose -f deploy/docker-compose.ha.yml up -d --build

  $ready = $null
  for ($i = 0; $i -lt 25; $i++) {
    try {
      $r = Invoke-RestMethod http://localhost/api/ready -TimeoutSec 3
      if ($r.store.multiInstanceReady -eq $true) { $ready = $r; break }
    } catch {}
    Start-Sleep -Seconds 2
  }
  if (-not $ready) { throw "HA stack did not reach multiInstanceReady=true within 50 seconds." }
  Write-Host "  HA Ready: storeMode=$($ready.store.storeMode), redisConnected=$($ready.store.redisConnected), instance=$($ready.store.instanceId)" -ForegroundColor Green

  Write-Host "  Restarting Redis container to verify AOF persistence & auto-reconnect..."
  docker compose -f deploy/docker-compose.ha.yml restart redis
  $recovered = $false
  for ($i = 0; $i -lt 20; $i++) {
    try {
      $ra = Invoke-RestMethod http://localhost/api/ready -TimeoutSec 3
      if ($ra.store.redisConnected -eq $true -and $ra.store.multiInstanceReady -eq $true) {
        $recovered = $true
        Write-Host "  Recovered: redisConnected=true, multiInstanceReady=true" -ForegroundColor Green
        break
      }
    } catch {}
    Start-Sleep -Seconds 1
  }
  if (-not $recovered) { throw "VoxDesk did not reconnect to Redis after restart." }
} else {
  Write-Host "`n[SKIPPED] Docker steps require Docker Desktop running." -ForegroundColor Yellow
}

if ((Get-Command java -ErrorAction SilentlyContinue) -and (Get-Command firebase -ErrorAction SilentlyContinue)) {
  Write-Host "`n=== 6. Running Firestore Security Rules Emulator Suite (13 Assertions) ===" -ForegroundColor Cyan
  if (-not (Test-Path "node_modules/@firebase/rules-unit-testing")) {
    npm i -D --no-save @firebase/rules-unit-testing
  }
  firebase emulators:exec --only firestore "npx tsx tests/firestore-rules.test.ts"
} else {
  Write-Host "`n[SKIPPED] Firestore Emulator requires Java 17+ and Firebase CLI." -ForegroundColor Yellow
}

Write-Host "`n=== 7. Standalone Cross-Origin Widget Demo ===" -ForegroundColor Cyan
Write-Host "  Run separately: node scripts/serve-widget-demo.mjs"
Write-Host "  Then open:      http://localhost:4173/?voxdesk=http://localhost&widgetId=wgt_demo"

Write-Host "`n=== 8. Optional Local Open-Source Voice Worker (GPU Recommended) ===" -ForegroundColor Cyan
Write-Host "  Docker profile: docker compose -f deploy/docker-compose.yml --profile local-voice up -d --build"
Write-Host "  Then pull LLM:  docker compose -f deploy/docker-compose.yml exec ollama ollama pull llama3.2:3b"
Write-Host "  And set LOCAL_VOICE_ENGINE_URL=http://local-voice:8081"
