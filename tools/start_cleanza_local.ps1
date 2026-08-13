# One-click Cleanza localhost launcher (canonical worktree, port 5000).
[CmdletBinding()]
param()

$ErrorActionPreference = 'Continue'

$RepoRoot = 'C:\Cleanza\cleanza_phase2_clean'
$Port = 5000
$AppUrl = "http://localhost:$Port"
$WebHostname = '127.0.0.1'
$RuntimeDir = Join-Path $RepoRoot '.tool-results\runtime'
$LogPath = Join-Path $RuntimeDir 'cleanza-local-launcher.log'
$StatePath = Join-Path $RuntimeDir 'cleanza-local-launcher.json'
$AnalyzeStampPath = Join-Path $RuntimeDir 'launcher-analyze.stamp'
$StartupFiles = @(
  'web\index.html',
  'lib\main.dart',
  'lib\core\firebase\app_check_bootstrap.dart',
  'lib\core\firebase\app_check_debug_web.dart',
  'pubspec.yaml',
  'tools\start_cleanza_local.ps1'
)

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Fail([string]$Message) {
  Write-Host ""
  Write-Host "CLEANZA START FAILED" -ForegroundColor Red
  Write-Host $Message -ForegroundColor Red
}

function Get-StartupFingerprint {
  $parts = @()
  foreach ($relative in $StartupFiles) {
    $full = Join-Path $RepoRoot $relative
    if (Test-Path $full) {
      $parts += (Get-FileHash -Path $full -Algorithm SHA256).Hash
    } else {
      $parts += "missing:$relative"
    }
  }
  return ($parts -join '|')
}

function Test-ShouldAnalyze {
  $fingerprint = Get-StartupFingerprint
  if (-not (Test-Path $AnalyzeStampPath)) {
    return $true
  }
  try {
    $saved = (Get-Content $AnalyzeStampPath -Raw -Encoding UTF8).Trim()
    return ($saved -ne $fingerprint)
  } catch {
    return $true
  }
}

function Save-AnalyzeStamp {
  (Get-StartupFingerprint) | Set-Content -Path $AnalyzeStampPath -Encoding UTF8 -NoNewline
}

function Test-LocalHttpReady {
  try {
    $response = Invoke-WebRequest -Uri $AppUrl -UseBasicParsing -TimeoutSec 8
    if ([int]$response.StatusCode -ne 200) {
      return @{ ok = $false; detail = "http_$($response.StatusCode)" }
    }
    $body = [string]$response.Content
    if ($body -match '(?i)flutter_bootstrap|main\.dart\.js|flutter\.js') {
      $entrypoint = $null
      try {
        $entrypoint = Invoke-WebRequest -Uri "$AppUrl/web_entrypoint.dart.lib.js" -UseBasicParsing -TimeoutSec 8
      } catch {
        return @{ ok = $false; detail = 'ddc_entrypoint_missing' }
      }
      $entrypointCt = [string]$entrypoint.Headers['Content-Type']
      $entrypointBody = [string]$entrypoint.Content
      if ([int]$entrypoint.StatusCode -ne 200) {
        return @{ ok = $false; detail = "ddc_entrypoint_http_$($entrypoint.StatusCode)" }
      }
      if ($entrypointCt -notmatch 'javascript' -or $entrypointBody -match '(?i)<!DOCTYPE html>') {
        return @{ ok = $false; detail = 'ddc_entrypoint_not_compiled' }
      }
      return @{ ok = $true; detail = 'flutter_ddc_ready' }
    }
    if ($body.Length -lt 200) {
      return @{ ok = $false; detail = "body_too_small_$($body.Length)" }
    }
    return @{ ok = $true; detail = 'http_200' }
  } catch {
    return @{ ok = $false; detail = $_.Exception.Message }
  }
}

function Test-FlutterLogFailure {
  param([string]$Path)
  $paths = @($Path, "${Path}.err")
  foreach ($candidate in $paths) {
    if (-not (Test-Path $candidate)) { continue }
    $tail = Get-Content $candidate -Tail 160 -ErrorAction SilentlyContinue
    $text = ($tail -join "`n")
    if ($text -match '(?i)Failed to compile|Error: Unable to|Could not find a file named|Target dart2js failed|Exception: Failed|Error: No pubspec') {
      return $true
    }
  }
  return $false
}

function Show-LastFlutterErrors {
  param([string]$Path)
  $paths = @($Path, "${Path}.err")
  $found = $false
  foreach ($candidate in $paths) {
    if (-not (Test-Path $candidate)) { continue }
    $found = $true
    Write-Host ""
    Write-Host "Last Flutter output ($candidate):" -ForegroundColor Yellow
    Get-Content $candidate -Tail 60 -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_ }
  }
  if (-not $found) {
    Write-Fail "No Flutter log found at $Path"
  }
}

function Invoke-ExternalCommand {
  param(
    [string]$Name,
    [string]$FilePath,
    [string[]]$ArgumentList,
    [string]$WorkingDirectory = $RepoRoot
  )

  Write-Step $Name
  Write-Host "Command: $FilePath $($ArgumentList -join ' ')"
  $output = & $FilePath @ArgumentList 2>&1
  $code = $LASTEXITCODE
  if ($output) {
    $output | ForEach-Object { Write-Host $_ }
  }
  if ($code -ne 0) {
    Write-Fail "Command failed (exit $code): $FilePath $($ArgumentList -join ' ')"
    exit $code
  }
}

$stopScript = Join-Path $PSScriptRoot 'stop_cleanza_local.ps1'
if (-not (Test-Path $stopScript)) {
  Write-Fail "Missing stop helper: $stopScript"
  Read-Host "Press Enter to close"
  exit 1
}
. $stopScript -RepoRoot $RepoRoot -Port $Port -Quiet:$false

Write-Host ""
Write-Host "Cleanza Local Launcher" -ForegroundColor Green
Write-Host "Worktree: $RepoRoot"
Write-Host "URL:      $AppUrl"
Write-Host ""

Write-Step "Confirm canonical worktree"
if (-not (Test-Path $RepoRoot)) {
  Write-Fail "Canonical worktree not found: $RepoRoot"
  Read-Host "Press Enter to close"
  exit 1
}
if (-not (Test-Path (Join-Path $RepoRoot 'pubspec.yaml'))) {
  Write-Fail "Invalid Flutter project (pubspec.yaml missing): $RepoRoot"
  Read-Host "Press Enter to close"
  exit 1
}
Set-Location $RepoRoot

Write-Step "Stop stale Cleanza localhost processes"
[void](Stop-CleanzaLocalDev -WorktreeRoot $RepoRoot -ListenPort $Port)

Write-Step "Verify port $Port is free"
if (-not (Ensure-CleanzaPortFree -WorktreeRoot $RepoRoot -ListenPort $Port)) {
  Write-Fail "Port $Port is still occupied by an unrelated process."
  Read-Host "Press Enter to close"
  exit 1
}

Write-Step "Remove safe generated web development artifacts"
$buildWeb = Join-Path $RepoRoot 'build\web'
$flutterBuild = Join-Path $RepoRoot '.dart_tool\flutter_build'
if (Test-Path $buildWeb) {
  Remove-Item -Path $buildWeb -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Removed $buildWeb"
}
if (Test-Path $flutterBuild) {
  Remove-Item -Path $flutterBuild -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "Removed $flutterBuild"
}

if (-not (Test-Path $RuntimeDir)) {
  New-Item -ItemType Directory -Path $RuntimeDir -Force | Out-Null
}
Set-Content -Path $LogPath -Value ("# Cleanza local launcher log started $(Get-Date -Format o)`n") -Encoding UTF8

Write-Step 'Bootstrap localhost App Check token server'
try {
  $bootstrapOut = & node (Join-Path $RepoRoot 'tool\bootstrap_app_check_localhost.js') 2>&1
  if ($LASTEXITCODE -eq 0) {
    $bootstrapProc = Start-Process `
      -FilePath 'node' `
      -ArgumentList @((Join-Path $RepoRoot 'tool\bootstrap_app_check_localhost.js'), '--daemon') `
      -WorkingDirectory $RepoRoot `
      -WindowStyle Hidden `
      -PassThru
    Write-Host "App Check token server running on port 5099 (PID $($bootstrapProc.Id))"
    Write-Host "First-time browser setup: $AppUrl/app_check_local_setup.html"
  } else {
    Write-Host $bootstrapOut
    Write-Host "App Check bootstrap not ready - run node tool/localhost_app_check_demo.js once if callables fail."
  }
} catch {
  Write-Host "App Check bootstrap skipped: $($_.Exception.Message)"
}

Invoke-ExternalCommand -Name 'flutter pub get' -FilePath 'flutter' -ArgumentList @('pub', 'get')

if (Test-ShouldAnalyze) {
  Invoke-ExternalCommand -Name 'flutter analyze (startup files changed)' -FilePath 'flutter' -ArgumentList @(
    'analyze',
    '--no-fatal-infos',
    '--no-fatal-warnings',
    'lib/main.dart',
    'lib/core/firebase/app_check_bootstrap.dart',
    'lib/core/firebase/app_check_debug_web.dart',
    'lib/core/firebase/app_check_debug_stub.dart',
    'lib/features/auth/controller/firestore_provider.dart'
  )
  Save-AnalyzeStamp
} else {
  Write-Step 'Skip flutter analyze (startup files unchanged)'
}

Write-Step 'Start Flutter web-server on port 5000'
$flutterArgs = @(
  'run',
  '-d', 'web-server',
  '--web-hostname', $WebHostname,
  '--web-port', "$Port"
)
$startCommand = "flutter $($flutterArgs -join ' ')"
Write-Host "Command: $startCommand"

$launcher = Start-Process `
  -FilePath 'flutter' `
  -ArgumentList $flutterArgs `
  -WorkingDirectory $RepoRoot `
  -RedirectStandardOutput $LogPath `
  -RedirectStandardError "${LogPath}.err" `
  -PassThru `
  -NoNewWindow

if (-not $launcher) {
  Write-Fail "Could not start Flutter process."
  Read-Host "Press Enter to close"
  exit 1
}

@{
  flutterProcessId = $launcher.Id
  dartProcessId    = $null
  port             = $Port
  url              = $AppUrl
  webHostname      = $WebHostname
  workingDirectory = $RepoRoot
  logPath          = $LogPath
  startTime        = (Get-Date).ToUniversalTime().ToString('o')
  status           = 'starting'
} | ConvertTo-Json -Depth 4 | Set-Content -Path $StatePath -Encoding UTF8

$deadline = (Get-Date).AddMinutes(4)
$ready = $false
$httpDetail = 'pending'

while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 3

  if (Test-FlutterLogFailure -Path $LogPath) {
    Write-Fail "Flutter compile/runtime failure detected."
    Write-Host "Failing command: $startCommand"
    Show-LastFlutterErrors -Path $LogPath
    Read-Host "Press Enter to close"
    exit 1
  }

  $alive = [bool](Get-Process -Id $launcher.Id -ErrorAction SilentlyContinue)
  if (-not $alive) {
    $shell = Test-LocalHttpReady
    if (-not $shell.ok) {
      Write-Fail "Flutter process exited before startup completed."
      Write-Host "Failing command: $startCommand"
      Show-LastFlutterErrors -Path $LogPath
      Read-Host "Press Enter to close"
      exit 1
    }
  }

  $shell = Test-LocalHttpReady
  $httpDetail = [string]$shell.detail
  $listeners = @(Get-CleanzaPortListeners -ListenPort $Port)
  if ($shell.ok -and $listeners.Count -gt 0) {
    $ready = $true
    @{
      flutterProcessId = $launcher.Id
      dartProcessId    = $listeners[0]
      port             = $Port
      url              = $AppUrl
      webHostname      = $WebHostname
      workingDirectory = $RepoRoot
      logPath          = $LogPath
      startTime        = (Get-Date).ToUniversalTime().ToString('o')
      status           = 'running'
    } | ConvertTo-Json -Depth 4 | Set-Content -Path $StatePath -Encoding UTF8
    break
  }

  Write-Host "Waiting for $AppUrl ... listeners=$($listeners -join ',') detail=$httpDetail launcherAlive=$alive"
}

if (-not $ready) {
  Write-Fail "Timed out waiting for $AppUrl (last check: $httpDetail)."
  Write-Host "Failing command: $startCommand"
  Show-LastFlutterErrors -Path $LogPath
  Read-Host "Press Enter to close"
  exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host " CLEANZA READY" -ForegroundColor Green
Write-Host " Open in Cursor Browser:" -ForegroundColor Green
Write-Host " $AppUrl" -ForegroundColor Green
Write-Host " First-time App Check: $AppUrl/app_check_local_setup.html" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Flutter is running in this window. Press Ctrl+C to stop."
Write-Host "Log file: $LogPath"
Write-Host ""

try {
  Wait-Process -Id $launcher.Id
} catch {
  Write-Host "Flutter process ended."
}

Show-LastFlutterErrors -Path $LogPath
Read-Host "Press Enter to close"
