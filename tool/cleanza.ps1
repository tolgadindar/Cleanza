<#
.SYNOPSIS
  Cleanza development control tool (format, analyze, tests, run, targeted deploy).
.EXAMPLE
  .\tool\cleanza.ps1 status
  .\tool\cleanza.ps1 feature team-offer-visibility
#>
[CmdletBinding()]
param(
  [Parameter(Position = 0)]
  [ValidateSet(
    'status', 'quick', 'feature', 'full', 'run', 'stop', 'open',
    'functions-build', 'deploy-function', 'deploy-rules',
    'deploy-functions-rules', 'report', 'self-test', 'help'
  )]
  [string]$Command = 'help',

  [Parameter(Position = 1)]
  [string]$Arg1 = ''
)

$ErrorActionPreference = 'Continue'
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $RepoRoot

$ResultsDir = Join-Path $RepoRoot '.tool-results'
$ManifestPath = Join-Path $RepoRoot 'tool\cleanza_test_manifest.json'
$Port = 5000
# Canonical local origin for Google OAuth JS origins + Cursor Simple Browser.
# Keep 127.0.0.1 authorized in Cloud Console as a fallback only — do not mix it
# into startup / health checks / browser open (causes origin_mismatch).
$AppHost = 'localhost'
$AppUrl = "http://${AppHost}:${Port}"
$FallbackLoopbackUrl = "http://127.0.0.1:${Port}"
$StartedAt = (Get-Date).ToUniversalTime().ToString('o')

function Ensure-ResultsDir {
  if (-not (Test-Path $ResultsDir)) {
    New-Item -ItemType Directory -Path $ResultsDir | Out-Null
  }
}

function Write-Report {
  param(
    [hashtable]$Data
  )
  Ensure-ResultsDir
  $Data.completedAt = (Get-Date).ToUniversalTime().ToString('o')
  if (-not $Data.startedAt) { $Data.startedAt = $StartedAt }
  $json = $Data | ConvertTo-Json -Depth 8
  $stamp = (Get-Date).ToString('yyyyMMdd-HHmmss')
  $jsonPath = Join-Path $ResultsDir 'latest.json'
  $txtPath = Join-Path $ResultsDir 'latest.txt'
  $stampPath = Join-Path $ResultsDir ("result-$stamp.json")
  Set-Content -Path $jsonPath -Value $json -Encoding UTF8
  Set-Content -Path $stampPath -Value $json -Encoding UTF8

  $lines = @(
    "Cleanza verification report"
    "command=$($Data.command)"
    "overallStatus=$($Data.overallStatus)"
    "startedAt=$($Data.startedAt)"
    "completedAt=$($Data.completedAt)"
    "formatResult=$($Data.formatResult)"
    "analyzeResult=$($Data.analyzeResult)"
    "focusedTestsRun=$($Data.focusedTestsRun) passed=$($Data.focusedPassed) failed=$($Data.focusedFailed)"
    "fullTestsRun=$($Data.fullTestsRun) passed=$($Data.fullPassed) failed=$($Data.fullFailed)"
    "functionsBuild=$($Data.functionsBuild)"
    "rulesTests=$($Data.rulesTests)"
    "deployment=$($Data.deployment)"
    "runtimeStarted=$($Data.runtimeStarted) port=$($Data.port)"
    "failures=$($Data.failures)"
    "skippedItems=$($Data.skippedItems)"
    "manualAcceptanceRoute=$($Data.manualAcceptanceRoute)"
  )
  Set-Content -Path $txtPath -Value ($lines -join [Environment]::NewLine) -Encoding UTF8
  Write-Output "REPORT_WRITTEN=$jsonPath"
}

function Get-GitChangedFiles {
  $out = @()
  $out += @(git status --porcelain 2>$null)
  return $out
}

function Get-ChangedDartFiles {
  $files = @()
  foreach ($line in (Get-GitChangedFiles)) {
    if (-not $line) { continue }
    $path = $line.Substring(3).Trim().Replace('\', '/')
    if ($path -match '\.dart$' -and (Test-Path (Join-Path $RepoRoot $path))) {
      if ($path -notmatch '\.bak$' -and $path -notmatch '_backups/') {
        $files += $path
      }
    }
  }
  return $files | Select-Object -Unique
}

function Warn-BackupDart {
  $warns = @()
  foreach ($line in (Get-GitChangedFiles)) {
    if ($line -match '\.dart$' -and ($line -match 'backup' -or $line -match '\.backup')) {
      $warns += $line
    }
  }
  Get-ChildItem -Path $RepoRoot -Recurse -Filter '*.backup*.dart' -ErrorAction SilentlyContinue |
    ForEach-Object { $warns += $_.FullName }
  return $warns | Select-Object -Unique
}

function Get-PortListener {
  $rows = @(netstat -ano | Select-String ":$Port\s")
  $pids = @()
  foreach ($r in $rows) {
    if ($r -match 'LISTENING\s+(\d+)\s*$') {
      $pids += [int]$Matches[1]
    }
  }
  return $pids | Select-Object -Unique
}

function Describe-Pid([int]$ProcessId) {
  try {
    $p = Get-Process -Id $ProcessId -ErrorAction Stop
    $path = $null
    try { $path = $p.Path } catch { }
    return [pscustomobject]@{
      Pid         = $ProcessId
      ProcessName = $p.ProcessName
      Path        = $path
    }
  } catch {
    return [pscustomobject]@{ Pid = $ProcessId; ProcessName = 'unknown'; Path = $null }
  }
}

function Is-CleanzaWebPid([int]$ProcessId) {
  $d = Describe-Pid $ProcessId
  $n = "$($d.ProcessName) $($d.Path)".ToLowerInvariant()
  if (-not ($n -match 'dart' -or $n -match 'flutter' -or $n -match 'cmd' -or $n -match 'cleanza')) {
    return $false
  }
  try {
    $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
    $cmd = [string]$cim.CommandLine
    if ($cmd -match '(?i)cleanza' -or $cmd -match '--web-port=5000' -or $cmd -match [regex]::Escape($RepoRoot)) {
      return $true
    }
    # dartvm listener on :5000 often has no repo path in CommandLine â€" accept if it owns our port.
    if ($n -match 'dart') {
      $listeners = @(Get-PortListener)
      if ($listeners -contains $ProcessId) { return $true }
    }
    if ($n -match 'cmd' -and $cmd -match '(?i)flutter' -and ($cmd -match '(?i)cleanza' -or $cmd -match '--web-port=5000')) {
      return $true
    }
  } catch { }
  return ($n -match 'dart' -or $n -match 'flutter')
}

function Test-LocalhostHttp {
  try {
    $r = Invoke-WebRequest -Uri $AppUrl -UseBasicParsing -TimeoutSec 8
    return [int]$r.StatusCode
  } catch {
    return 0
  }
}

function Test-CleanzaAppShell {
  try {
    $r = Invoke-WebRequest -Uri $AppUrl -UseBasicParsing -TimeoutSec 8
    if ([int]$r.StatusCode -ne 200) {
      return @{ ok = $false; detail = "status_$($r.StatusCode)" }
    }
    $c = [string]$r.Content
    if ($c -match '(?i)ERR_CONNECTION|This site can.?t be reached|connection refused|Unable to connect') {
      return @{ ok = $false; detail = 'connection_error_page' }
    }
    if ($c -match '(?i)flutter_bootstrap|flutter\.js|main\.dart\.js|flutter_service_worker|Flutter') {
      # `flutter run -d web-server` exposes index.html before dart2js has
      # finished. Treating that bootstrap shell as READY produces a white
      # page and records a dead/temporary listener PID. The compiled entry
      # asset is the first stable signal that the application can render.
      try {
        $entry = Invoke-WebRequest -Uri "$AppUrl/main.dart.js" -UseBasicParsing -TimeoutSec 8
        if ([int]$entry.StatusCode -eq 200 -and ([string]$entry.Content).Length -gt 1024) {
          return @{
            ok = $true
            detail = 'flutter_compiled_entry'
            length = $c.Length
            entryLength = ([string]$entry.Content).Length
          }
        }
        return @{ ok = $false; detail = 'flutter_entry_not_ready' }
      } catch {
        return @{ ok = $false; detail = 'flutter_entry_not_ready' }
      }
    }
    if ($c.Length -lt 200) {
      return @{ ok = $false; detail = "body_too_small:$($c.Length)" }
    }
    return @{ ok = $true; detail = 'http_200_body'; length = $c.Length }
  } catch {
    return @{ ok = $false; detail = $_.Exception.Message }
  }
}

function Ensure-RuntimeDir {
  Ensure-ResultsDir
  $dir = Join-Path $ResultsDir 'runtime'
  if (-not (Test-Path $dir)) {
    New-Item -ItemType Directory -Path $dir | Out-Null
  }
  return $dir
}

function Get-FlutterServerStatePath {
  return (Join-Path (Ensure-RuntimeDir) 'cleanza-web-process.json')
}

function Get-FlutterServerLogPath {
  return (Join-Path (Ensure-RuntimeDir) 'cleanza-web.log')
}

function Read-FlutterServerState {
  $path = Get-FlutterServerStatePath
  $legacy = Join-Path $ResultsDir 'flutter-web-server.json'
  if (-not (Test-Path $path) -and (Test-Path $legacy)) {
    Copy-Item $legacy $path -Force -ErrorAction SilentlyContinue
  }
  if (-not (Test-Path $path)) { return $null }
  try {
    return (Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json)
  } catch {
    return $null
  }
}

function Write-FlutterServerState {
  param([hashtable]$State)
  Ensure-RuntimeDir
  $path = Get-FlutterServerStatePath
  if (-not $State.logPath) {
    $State.logPath = (Get-FlutterServerLogPath)
  }
  ($State | ConvertTo-Json -Depth 6) | Set-Content -Path $path -Encoding UTF8
  Write-Output "FLUTTER_SERVER_STATE=$path"
}

function Test-LogCompileFailure([string]$LogPath) {
  if (-not (Test-Path $LogPath)) { return $false }
  $tail = Get-Content $LogPath -Tail 120 -ErrorAction SilentlyContinue
  $text = ($tail -join "`n")
  if ($text -match '(?i)Failed to compile|Error: Unable to|Could not find a file named|Target dart2js failed|Exception: Failed|Error: No pubspec') {
    return $true
  }
  return $false
}

function Stop-RecordedCleanzaServer {
  $stopped = @()
  $state = Read-FlutterServerState
  $candidates = @()
  if ($state) {
    if ($state.flutterProcessId) { $candidates += [int]$state.flutterProcessId }
    if ($state.childDartProcessId) { $candidates += [int]$state.childDartProcessId }
  }
  foreach ($procId in @(Get-PortListener)) {
    $d = Describe-Pid $procId
    Write-Output "PORT_LISTENER pid=$($d.Pid) name=$($d.ProcessName) path=$($d.Path)"
    if (Is-CleanzaWebPid $procId) {
      $candidates += $procId
    } else {
      Write-Output "PORT_HELD_BY_UNRELATED pid=$procId - stop will not kill this process"
    }
  }
  $candidates = @($candidates | Where-Object { $_ -gt 0 } | Select-Object -Unique)
  foreach ($procId in $candidates) {
    $d = Describe-Pid $procId
    Write-Output "STOP_CANDIDATE pid=$($d.Pid) name=$($d.ProcessName) path=$($d.Path)"
    if (-not (Is-CleanzaWebPid $procId)) {
      Write-Output "SKIPPED_UNRELATED pid=$procId"
      continue
    }
    try {
      Get-CimInstance Win32_Process -Filter "ParentProcessId=$procId" -ErrorAction SilentlyContinue |
        ForEach-Object {
          $childId = [int]$_.ProcessId
          if (Is-CleanzaWebPid $childId) {
            Stop-Process -Id $childId -Force -ErrorAction SilentlyContinue
            Write-Output "STOPPED_CHILD pid=$childId"
            $stopped += $childId
          }
        }
      Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
      Write-Output "STOPPED pid=$procId"
      $stopped += $procId
    } catch {
      Write-Output "STOP_FAIL pid=$procId err=$($_.Exception.Message)"
    }
  }
  Start-Sleep -Seconds 2
  return @($stopped | Select-Object -Unique)
}

function Request-CursorInternalPreview([string]$Url) {
  if ([string]::IsNullOrWhiteSpace($Url) -or $Url -notmatch '^https?://') {
    return @{
      status = 'FAILED'
      detail = 'invalid_url'
      externalBrowserOpened = $false
    }
  }
  $escaped = [uri]::EscapeDataString($Url)
  $uri = "vscode://vscode.simple-browser/show?url=$escaped"
  $cursorCmd = Get-Command cursor -ErrorAction SilentlyContinue
  if (-not $cursorCmd) {
    Write-Output 'CURSOR_PREVIEW=UNAVAILABLE (cursor CLI not found)'
    Write-Output 'Cursor internal preview could not be opened automatically.'
    return @{
      status = 'UNAVAILABLE'
      detail = 'cursor_cli_missing'
      externalBrowserOpened = $false
    }
  }
  try {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $out = & cursor --open-url $uri 2>&1
    $code = $LASTEXITCODE
    $ErrorActionPreference = $prev
    $outText = ($out | Out-String).Trim()
    if ($code -eq 0) {
      Write-Output "CURSOR_PREVIEW=OPENED uri=$uri"
      return @{
        status = 'OPENED'
        detail = "cursor --open-url ($uri)"
        externalBrowserOpened = $false
      }
    }
    Write-Output "CURSOR_PREVIEW=FAILED exit=$code $outText"
    Write-Output 'Cursor internal preview could not be opened automatically.'
    return @{
      status = 'FAILED'
      detail = "exit_$code $outText"
      externalBrowserOpened = $false
    }
  } catch {
    Write-Output "CURSOR_PREVIEW=UNAVAILABLE $($_.Exception.Message)"
    Write-Output 'Cursor internal preview could not be opened automatically.'
    return @{
      status = 'UNAVAILABLE'
      detail = $_.Exception.Message
      externalBrowserOpened = $false
    }
  }
}

function Start-CleanzaFlutterWebServer {
  param([string]$LogPath)
  Ensure-RuntimeDir
  Set-Content -Path $LogPath -Value ("# Cleanza flutter web-server log started $(Get-Date -Format o)`n") -Encoding UTF8
  $cmdLine = "cd /d `"$RepoRoot`" && flutter run -d web-server --web-port=$Port --web-hostname=localhost >> `"$LogPath`" 2>&1"
  Write-Output "START_CMD=cmd /c $cmdLine"
  $launcher = Start-Process -FilePath $env:ComSpec -ArgumentList @('/c', $cmdLine) `
    -WorkingDirectory $RepoRoot -WindowStyle Hidden -PassThru
  if (-not $launcher) {
    throw "Failed to start cmd.exe launcher for flutter web-server"
  }
  return $launcher
}

<#
.SYNOPSIS
  Ensure Cleanza web-server on port 5000 (reuse healthy, kill stale Cleanza only),
  wait for HTTP 200, request Cursor Simple Browser (never OS default browser).
#>
function Invoke-OpenApp {
  param(
    [switch]$SkipPreview,
    [int]$WaitSeconds = 120
  )

  Ensure-RuntimeDir
  $logPath = Get-FlutterServerLogPath
  $failures = @()
  $action = 'none'
  $procId = $null
  $flutterPid = $null
  $http = 0
  $runtimeStarted = $false
  $cursorPreview = 'UNAVAILABLE'
  $cursorPreviewDetail = ''
  $externalBrowserOpened = $false
  $shellOk = $false
  $shellDetail = ''

  $pids = @(Get-PortListener)
  $healthy = $false

  if ($pids.Count -gt 0) {
    foreach ($procIdCand in $pids) {
      $d = Describe-Pid $procIdCand
      Write-Output "EXISTING pid=$($d.Pid) name=$($d.ProcessName) path=$($d.Path)"
      if (-not (Is-CleanzaWebPid $procIdCand)) {
        $failures += "PORT_HELD_BY_UNRELATED:$procIdCand"
        Write-Error "Port $Port held by unrelated process pid=$procIdCand ($($d.ProcessName)). Refusing to kill."
        return @{
          ok                    = $false
          action                = 'blocked'
          processId             = $procIdCand
          flutterProcessId      = $null
          httpCheck             = 0
          cursorPreview         = 'UNAVAILABLE'
          externalBrowserOpened = $false
          openedInsideCursor    = $false
          runtimeStarted        = $false
          failures              = $failures
          overallStatus         = 'BLOCKED'
          logPath               = $logPath
          appShellDetail        = ''
        }
      }
    }

    $http = Test-LocalhostHttp
    $shell = Test-CleanzaAppShell
    $shellOk = [bool]$shell.ok
    $shellDetail = [string]$shell.detail
    if ($http -eq 200 -and $shellOk) {
      $healthy = $true
      $procId = $pids[0]
      $action = 'reused'
      $runtimeStarted = $true
      Write-Output "REUSING healthy Cleanza server pid=$procId HTTP=200 shell=$shellDetail"
      $state = Read-FlutterServerState
      if ($state -and $state.flutterProcessId) { $flutterPid = [int]$state.flutterProcessId }
      Write-FlutterServerState @{
        flutterProcessId   = $flutterPid
        childDartProcessId = $procId
        port               = $Port
        startTime          = $(if ($state -and $state.startTime) { $state.startTime } else { (Get-Date).ToUniversalTime().ToString('o') })
        logPath            = $logPath
        status             = 'running'
        reused             = $true
        url                = "$AppUrl"
        workingDirectory   = $RepoRoot
      }
    } else {
      Write-Output "STALE Cleanza listener HTTP=$http shell=$shellDetail - stopping Cleanza PIDs only"
      [void](Stop-RecordedCleanzaServer)
      $action = 'restarted'
    }
  } else {
    $action = 'started'
    Write-Output "port${Port}=free"
  }

  if (-not $healthy) {
    Write-Output "Starting flutter web-server on port ${Port}; background; log=$logPath ..."
    if (-not (Test-Path $RepoRoot)) {
      $failures += "REPO_ROOT_MISSING:$RepoRoot"
      Write-Error "Repository root missing: $RepoRoot"
    } else {
      $startStamp = (Get-Date).ToUniversalTime().ToString('o')
      try {
        $launcher = Start-CleanzaFlutterWebServer -LogPath $logPath
        $flutterPid = $launcher.Id
        $runtimeStarted = $true
        Write-Output "LAUNCHER_PID=$flutterPid"
        Write-FlutterServerState @{
          flutterProcessId   = $flutterPid
          childDartProcessId = $null
          port               = $Port
          startTime          = $startStamp
          logPath            = $logPath
          status             = 'starting'
          reused             = $false
          url                = "$AppUrl"
          workingDirectory   = $RepoRoot
        }

        $deadline = (Get-Date).AddSeconds($WaitSeconds)
        while ((Get-Date) -lt $deadline) {
          Start-Sleep -Seconds 3
          $launcherAlive = [bool](Get-Process -Id $flutterPid -ErrorAction SilentlyContinue)
          if (-not $launcherAlive) {
            $pids = @(Get-PortListener)
            $http = Test-LocalhostHttp
            if ($pids.Count -eq 0 -or $http -ne 200) {
              if (Test-LogCompileFailure $logPath) {
                $failures += 'COMPILE_FAILED_SEE_LOG'
              } else {
                $failures += 'LAUNCHER_EXITED_EARLY'
              }
              Write-Error "Flutter launcher exited early. See $logPath"
              break
            }
          }
          if (Test-LogCompileFailure $logPath) {
            $failures += 'COMPILE_FAILED_SEE_LOG'
            Write-Error "Flutter compilation failed. See $logPath"
            break
          }
          $pids = @(Get-PortListener)
          $http = Test-LocalhostHttp
          $shell = Test-CleanzaAppShell
          $shellOk = [bool]$shell.ok
          $shellDetail = [string]$shell.detail
          if ($pids.Count -gt 0 -and $http -eq 200 -and $shellOk) {
            $procId = $pids[0]
            if (-not (Is-CleanzaWebPid $procId)) {
              $failures += "PORT_HELD_BY_UNRELATED:$procId"
              break
            }
            $healthy = $true
            Write-Output "READY pid=$procId HTTP=$http shell=$shellDetail"
            Write-FlutterServerState @{
              flutterProcessId   = $flutterPid
              childDartProcessId = $procId
              port               = $Port
              startTime          = $startStamp
              logPath            = $logPath
              status             = 'running'
              reused             = $false
              url                = "$AppUrl"
              workingDirectory   = $RepoRoot
            }
            break
          }
          Write-Output "WAITING listeners=$(($pids -join ',')) http=$http shell=$shellDetail launcherAlive=$launcherAlive"
        }

        if (-not $healthy -and ($failures.Count -eq 0)) {
          $failures += "STARTUP_TIMEOUT_OR_HTTP_FAIL:http=$http"
          Write-Error "Cleanza startup failed: port listening=$($pids.Count -gt 0) http=$http after ${WaitSeconds}s. Log: $logPath"
          Write-FlutterServerState @{
            flutterProcessId   = $flutterPid
            childDartProcessId = $(if ($pids.Count -gt 0) { $pids[0] } else { $null })
            port               = $Port
            startTime          = $startStamp
            logPath            = $logPath
            status             = 'failed'
            reused             = $false
            url                = "$AppUrl"
            workingDirectory   = $RepoRoot
          }
        }
      } catch {
        $failures += "START_EXCEPTION:$($_.Exception.Message)"
        Write-Error $_
      }
    }
  }

  $openedInsideCursor = $false
  if ($healthy -and $http -eq 200 -and -not $SkipPreview) {
    $preview = Request-CursorInternalPreview "$AppUrl"
    $cursorPreview = $preview.status
    $cursorPreviewDetail = $preview.detail
    $externalBrowserOpened = [bool]$preview.externalBrowserOpened
    $openedInsideCursor = ($cursorPreview -eq 'OPENED')
    $shell = Test-CleanzaAppShell
    $shellOk = [bool]$shell.ok
    $shellDetail = [string]$shell.detail
    if (-not $shellOk) {
      $failures += "APP_SHELL_FAIL:$shellDetail"
      $healthy = $false
    }
  } elseif ($SkipPreview) {
    $cursorPreview = 'SKIPPED'
  }

  $status = 'FAIL'
  if ($failures -match 'PORT_HELD') {
    $status = 'BLOCKED'
  } elseif ($healthy -and $http -eq 200 -and $shellOk) {
    if ($SkipPreview) {
      $status = 'PASS'
    } elseif ($openedInsideCursor -and -not $externalBrowserOpened) {
      $status = 'PASS'
    } else {
      $status = 'PARTIAL'
      $failures += "CURSOR_BROWSER_NOT_CONFIRMED:$cursorPreview"
    }
  }

  if ($http -eq 200 -and $shellOk) {
    Write-Output "APPLICATION_URL=$AppUrl"
  }

  Write-Output "OPENED_INSIDE_CURSOR=$openedInsideCursor"
  Write-Output "EXTERNAL_BROWSER_OPENED=$externalBrowserOpened"
  Write-Output "APP_SHELL=$shellDetail"
  Write-Output "RUNTIME_LOG=$logPath"

  return @{
    ok                    = ($status -eq 'PASS')
    action                = $action
    processId             = $procId
    flutterProcessId      = $flutterPid
    httpCheck             = $http
    cursorPreview         = $cursorPreview
    cursorPreviewDetail   = $cursorPreviewDetail
    externalBrowserOpened = $externalBrowserOpened
    openedInsideCursor    = $openedInsideCursor
    browserOpened         = $false
    runtimeStarted        = $runtimeStarted
    failures              = $failures
    overallStatus         = $status
    logPath               = $logPath
    appShellDetail        = $shellDetail
  }
}

function Invoke-FormatChanged {
  $dart = @(Get-ChangedDartFiles)
  if ($dart.Count -eq 0) {
    return 'SKIPPED_NO_CHANGED_DART'
  }
  $args = @('format') + $dart
  & dart @args 2>&1 | Out-Host
  if ($LASTEXITCODE -ne 0) { return "FAIL_EXIT_$LASTEXITCODE" }
  return "OK ($($dart.Count) files)"
}

function Invoke-Analyze {
  param([string[]]$Paths = @())
  if ($Paths -and $Paths.Count -gt 0) {
    $existing = @($Paths | Where-Object { Test-Path (Join-Path $RepoRoot $_) })
    if ($existing.Count -eq 0) {
      & flutter analyze --no-fatal-infos 2>&1 | Out-Host
    } else {
      & flutter analyze --no-fatal-infos @existing 2>&1 | Out-Host
    }
  } else {
    & flutter analyze --no-fatal-infos 2>&1 | Out-Host
  }
  if ($LASTEXITCODE -ne 0) { return "FAIL_EXIT_$LASTEXITCODE" }
  return 'OK'
}

function Parse-FlutterTestOutput([string[]]$Lines) {
  $passed = 0
  $failed = 0
  $ran = $false
  foreach ($line in $Lines) {
    if ($line -match '\+(\d+)\s+-(\d+):\s+Some tests failed') {
      $passed = [int]$Matches[1]
      $failed = [int]$Matches[2]
      $ran = $true
    } elseif ($line -match '\+(\d+)(?:\s+-0)?:\s+All tests passed') {
      $passed = [int]$Matches[1]
      $failed = 0
      $ran = $true
    } elseif ($line -match 'All tests passed!') {
      $ran = $true
    }
  }
  return @{ ran = $ran; passed = $passed; failed = $failed }
}

function Invoke-FlutterTests([string[]]$Paths) {
  $existing = @()
  $missing = @()
  foreach ($p in $Paths) {
    if ([string]::IsNullOrWhiteSpace($p)) { continue }
    if (Test-Path (Join-Path $RepoRoot $p)) { $existing += $p } else { $missing += $p }
  }
  if ($existing.Count -eq 0) {
    return @{
      result = 'NOT_CONFIGURED'
      passed = 0
      failed = 0
      ran = $false
      missing = $missing
      output = @()
    }
  }
  $out = & flutter test @existing 2>&1
  $out | Out-Host
  $parsed = Parse-FlutterTestOutput @($out | ForEach-Object { "$_" })
  $exit = $LASTEXITCODE
  if (-not $parsed.ran -and $exit -eq 0) {
    # Fallback: count +N lines
    $last = ($out | Select-String '\+\d+' | Select-Object -Last 1)
    if ($last -and "$last" -match '\+(\d+)') {
      $parsed.passed = [int]$Matches[1]
      $parsed.ran = $true
    }
  }
  return @{
    result  = $(if ($exit -eq 0) { 'OK' } else { "FAIL_EXIT_$exit" })
    passed  = $parsed.passed
    failed  = $parsed.failed
    ran     = $parsed.ran
    missing = $missing
    output  = @($out)
    exitCode = $exit
  }
}

function Get-FeatureSpec([string]$Key) {
  if (-not (Test-Path $ManifestPath)) {
    throw "Manifest missing: $ManifestPath"
  }
  $manifest = Get-Content $ManifestPath -Raw | ConvertFrom-Json
  $feat = $manifest.features.$Key
  if (-not $feat) {
    throw "Unknown feature key: $Key. See tool/cleanza_test_manifest.json"
  }
  return $feat
}

function Collect-FeaturePaths($Feat) {
  $paths = @()
  if ($Feat.unit) { $paths += @($Feat.unit) }
  if ($Feat.widget) { $paths += @($Feat.widget) }
  if ($Feat.integration) { $paths += @($Feat.integration) }
  return $paths
}

function Invoke-FunctionsBuild {
  Push-Location (Join-Path $RepoRoot 'functions')
  try {
    & npm run build 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) { return "FAIL_EXIT_$LASTEXITCODE" }
    return 'OK'
  } finally {
    Pop-Location
  }
}

function Cmd-Status {
  $branch = (git rev-parse --abbrev-ref HEAD 2>$null)
  $changed = @(Get-GitChangedFiles)
  $dart = @(Get-ChangedDartFiles)
  $backupWarn = @(Warn-BackupDart)
  $pids = @(Get-PortListener)
  $http = Test-LocalhostHttp
  $state = Read-FlutterServerState
  Write-Output "branch=$branch"
  Write-Output "changedCount=$($changed.Count)"
  $changed | ForEach-Object { Write-Output "CHANGED $_" }
  Write-Output "changedDart=$($dart.Count)"
  $flutterTouched = ($changed | Where-Object { $_ -match 'lib/|test/|pubspec' }).Count -gt 0
  $functionsTouched = ($changed | Where-Object { $_ -match 'functions/' }).Count -gt 0
  Write-Output "flutterTouched=$flutterTouched functionsTouched=$functionsTouched"
  if ($backupWarn.Count -gt 0) {
    Write-Output 'BACKUP_DART_WARNING=true'
    $backupWarn | ForEach-Object { Write-Output "BACKUP_DART $_" }
  } else {
    Write-Output 'BACKUP_DART_WARNING=false'
  }
  if ($pids.Count -eq 0) {
    Write-Output "port${Port}=free"
  } else {
    foreach ($procId in $pids) {
      $d = Describe-Pid $procId
      Write-Output "port${Port}=LISTEN pid=$($d.Pid) name=$($d.ProcessName) path=$($d.Path)"
    }
  }
  Write-Output "httpCheck=$http"
  if ($state) {
    $recFlutter = $state.flutterProcessId
    $recDart = $state.childDartProcessId
    $flutterAlive = $false
    $dartAlive = $false
    if ($recFlutter) {
      $flutterAlive = [bool](Get-Process -Id ([int]$recFlutter) -ErrorAction SilentlyContinue)
    }
    if ($recDart) {
      $dartAlive = [bool](Get-Process -Id ([int]$recDart) -ErrorAction SilentlyContinue)
    }
    Write-Output "recordedFlutterPid=$recFlutter alive=$flutterAlive"
    Write-Output "recordedDartPid=$recDart alive=$dartAlive"
    Write-Output "recordedStatus=$($state.status)"
    Write-Output "recordedLog=$($state.logPath)"
  } else {
    Write-Output 'recordedFlutterPid=none'
  }
  Write-Report @{
    command               = 'status'
    startedAt             = $StartedAt
    changedFiles          = $changed
    formatResult          = 'N/A'
    analyzeResult         = 'N/A'
    focusedTestsRun       = $false
    focusedPassed         = 0
    focusedFailed         = 0
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = 'N/A'
    rulesTests            = 'N/A'
    deployment            = 'N/A'
    runtimeStarted        = ($pids.Count -gt 0)
    port                  = $Port
    processId             = $(if ($pids.Count -gt 0) { $pids[0] } else { $null })
    httpCheck             = $http
    externalBrowserOpened = $false
    failures              = @()
    skippedItems          = @()
    manualAcceptanceRoute = "$AppUrl"
    overallStatus         = 'PASS'
  }
}

function Cmd-Quick {
  $failures = @()
  $skipped = @()
  $fmt = Invoke-FormatChanged
  if ($fmt -like 'FAIL*') { $failures += "format:$fmt" }

  $paths = @()
  $analyzePaths = @()
  $changed = @(Get-GitChangedFiles)
  if ($changed -match 'customer_team_offer|customer_active_flow|team_service') {
    $feat = Get-FeatureSpec 'team-offer-visibility'
    $paths = Collect-FeaturePaths $feat
    if ($feat.analyzePaths) { $analyzePaths = @($feat.analyzePaths) }
  }

  $analyze = Invoke-Analyze -Paths $analyzePaths
  if ($analyze -like 'FAIL*') { $failures += "analyze:$analyze" }

  $focus = @{
    result = 'SKIPPED_NO_FEATURE_MAP'
    passed = 0
    failed = 0
    ran = $false
  }
  if ($paths.Count -gt 0) {
    $focus = Invoke-FlutterTests $paths
    if ($focus.result -like 'FAIL*') { $failures += "focused:$($focus.result)" }
    if ($focus.missing.Count -gt 0) {
      $skipped += ($focus.missing | ForEach-Object { "MISSING_TEST:$_" })
    }
  } else {
    $skipped += 'FOCUSED_TESTS_NOT_AUTO_MAPPED'
  }

  $status = if ($failures.Count -eq 0) {
    if ($skipped.Count -gt 0) { 'PARTIAL' } else { 'PASS' }
  } else { 'FAIL' }

  Write-Report @{
    command               = 'quick'
    startedAt             = $StartedAt
    changedFiles          = $changed
    formatResult          = $fmt
    analyzeResult         = $analyze
    focusedTestsRun       = [bool]$focus.ran
    focusedPassed         = $focus.passed
    focusedFailed         = $focus.failed
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = 'SKIPPED'
    rulesTests            = 'SKIPPED'
    deployment            = 'SKIPPED'
    runtimeStarted        = $false
    port                  = $Port
    failures              = $failures
    skippedItems          = $skipped
    manualAcceptanceRoute = 'N/A'
    overallStatus         = $status
  }
  if ($status -eq 'FAIL') { exit 1 }
}

function Cmd-Feature([string]$Key) {
  if ([string]::IsNullOrWhiteSpace($Key)) {
    Write-Error 'Usage: .\tool\cleanza.ps1 feature <feature-key>'
    exit 2
  }
  try {
    $feat = Get-FeatureSpec $Key
  } catch {
    Write-Error "$_"
    exit 2
  }
  $failures = @()
  $skipped = @()
  if ($feat.note) { $skipped += [string]$feat.note }

  $analyzePaths = @()
  if ($feat.analyzePaths) { $analyzePaths = @($feat.analyzePaths) }
  $analyze = Invoke-Analyze -Paths $analyzePaths
  if ($analyze -like 'FAIL*') { $failures += "analyze:$analyze" }

  $paths = Collect-FeaturePaths $feat
  $unitPaths = @($feat.unit)
  $widgetPaths = @($feat.widget)
  $intPaths = @($feat.integration)

  if (($unitPaths + $widgetPaths + $intPaths | Where-Object { $_ }).Count -eq 0) {
    $skipped += 'NOT_CONFIGURED'
    $focus = @{ result = 'NOT_CONFIGURED'; passed = 0; failed = 0; ran = $false; missing = @() }
  } else {
    $focus = Invoke-FlutterTests $paths
    if ($focus.result -eq 'NOT_CONFIGURED') { $skipped += 'NOT_CONFIGURED' }
    if ($focus.result -like 'FAIL*') { $failures += "focused:$($focus.result)" }
    foreach ($m in @($focus.missing)) { $skipped += "MISSING_TEST:$m" }
  }

  $fnBuild = 'SKIPPED'
  $changed = @(Get-GitChangedFiles)
  if ($changed -match 'functions/') {
    $fnBuild = Invoke-FunctionsBuild
    if ($fnBuild -like 'FAIL*') { $failures += "functions:$fnBuild" }
  }

  $rules = 'SKIPPED'
  if ($changed -match 'firestore\.rules') {
    $rulesRun = Invoke-FlutterTests @('test/unit/super_test_persona_firestore_rules_contract_test.dart')
    $rules = $rulesRun.result
    if ($rules -like 'FAIL*') { $failures += "rules:$rules" }
  }

  $status = if ($failures.Count -eq 0) {
    if ($skipped -contains 'NOT_CONFIGURED' -and -not $focus.ran) { 'PARTIAL' }
    elseif ($skipped.Count -gt 0) { 'PARTIAL' }
    else { 'PASS' }
  } else { 'FAIL' }

  Write-Output "--- application open workflow ---"
  $rt = Invoke-OpenApp
  $rtFails = @($rt.failures | Where-Object { $_ -ne $null -and "$_" -ne '' })
  if (-not $rt.ok) {
    $failures += $rtFails
    if ($status -ne 'FAIL') {
      $status = $rt.overallStatus
    }
  }

  Write-Report @{
    command               = "feature:$Key"
    startedAt             = $StartedAt
    changedFiles          = $changed
    formatResult          = 'SKIPPED'
    analyzeResult         = $analyze
    focusedTestsRun       = [bool]$focus.ran
    focusedPassed         = $focus.passed
    focusedFailed         = $focus.failed
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = $fnBuild
    rulesTests            = $rules
    deployment            = 'SKIPPED'
    runtimeStarted        = [bool]$rt.runtimeStarted
    port                  = $Port
    processId             = $rt.processId
    httpCheck             = $rt.httpCheck
    browserOpened         = $false
    cursorPreview         = $rt.cursorPreview
    externalBrowserOpened = [bool]$rt.externalBrowserOpened
    runtimeAction         = $rt.action
    failures              = @($failures | Where-Object { $_ -ne $null -and "$_" -ne '' })
    skippedItems          = $skipped
    manualAcceptanceRoute = "$AppUrl"
    overallStatus         = $status
  }
  if ($status -eq 'FAIL' -or $status -eq 'BLOCKED') { exit 1 }
}

function Cmd-Full {
  $failures = @()
  $skipped = @()
  $fmt = Invoke-FormatChanged
  if ($fmt -like 'FAIL*') { $failures += "format:$fmt" }
  $analyze = Invoke-Analyze
  if ($analyze -like 'FAIL*') { $failures += "analyze:$analyze" }

  $out = & flutter test 2>&1
  $out | Out-Host
  $parsed = Parse-FlutterTestOutput @($out | ForEach-Object { "$_" })
  $fullExit = $LASTEXITCODE
  if ($fullExit -ne 0) { $failures += "full:FAIL_EXIT_$fullExit" }

  if (Test-Path (Join-Path $RepoRoot 'integration_test')) {
    $skipped += 'INTEGRATION_TEST_DIR_PRESENT_BUT_NOT_AUTO_RUN'
  } else {
    $skipped += 'INTEGRATION_TEST_NOT_CONFIGURED'
  }

  $fnBuild = Invoke-FunctionsBuild
  if ($fnBuild -like 'FAIL*') { $failures += "functions:$fnBuild" }

  $rulesRun = Invoke-FlutterTests @('test/unit/super_test_persona_firestore_rules_contract_test.dart')
  if ($rulesRun.result -like 'FAIL*') { $failures += "rules:$($rulesRun.result)" }

  $status = if ($failures.Count -eq 0) { 'PASS' } else { 'FAIL' }
  Write-Report @{
    command               = 'full'
    startedAt             = $StartedAt
    changedFiles          = @(Get-GitChangedFiles)
    formatResult          = $fmt
    analyzeResult         = $analyze
    focusedTestsRun       = $false
    focusedPassed         = 0
    focusedFailed         = 0
    fullTestsRun          = $true
    fullPassed            = $parsed.passed
    fullFailed            = $parsed.failed
    functionsBuild        = $fnBuild
    rulesTests            = $rulesRun.result
    deployment            = 'SKIPPED'
    runtimeStarted        = $false
    port                  = $Port
    failures              = $failures
    skippedItems          = $skipped
    manualAcceptanceRoute = 'N/A'
    overallStatus         = $status
  }
  if ($status -eq 'FAIL') { exit 1 }
}

function Cmd-Stop {
  Write-Output 'Stopping recorded Cleanza Flutter web-server only ...'
  $stopped = @(Stop-RecordedCleanzaServer)
  $left = @(Get-PortListener)
  $http = Test-LocalhostHttp
  Write-Output "stoppedCount=$($stopped.Count) leftListeners=$($left.Count) http=$http"
  if ($left.Count -eq 0) {
    Write-FlutterServerState @{
      flutterProcessId   = $null
      childDartProcessId = $null
      port               = $Port
      startTime          = $null
      logPath            = (Get-FlutterServerLogPath)
      status             = 'stopped'
      reused             = $false
      url                = "$AppUrl"
    }
  }
  Write-Report @{
    command               = 'stop'
    startedAt             = $StartedAt
    changedFiles          = @()
    formatResult          = 'N/A'
    analyzeResult         = 'N/A'
    focusedTestsRun       = $false
    focusedPassed         = 0
    focusedFailed         = 0
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = 'N/A'
    rulesTests            = 'N/A'
    deployment            = 'N/A'
    runtimeStarted        = ($left.Count -gt 0)
    port                  = $Port
    httpCheck             = $http
    externalBrowserOpened = $false
    failures              = @()
    skippedItems          = @()
    manualAcceptanceRoute = "$AppUrl"
    overallStatus         = $(if ($left.Count -eq 0) { 'PASS' } else { 'PARTIAL' })
  }
}

function Cmd-Run {
  # Start/ensure server without Cursor preview.
  $rt = Invoke-OpenApp -SkipPreview
  $rtFails = @($rt.failures | Where-Object { $_ -ne $null -and "$_" -ne '' })
  Write-Report @{
    command               = 'run'
    startedAt             = $StartedAt
    changedFiles          = @()
    formatResult          = 'N/A'
    analyzeResult         = 'N/A'
    focusedTestsRun       = $false
    focusedPassed         = 0
    focusedFailed         = 0
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = 'N/A'
    rulesTests            = 'N/A'
    deployment            = 'N/A'
    runtimeStarted        = [bool]$rt.runtimeStarted
    port                  = $Port
    processId             = $rt.processId
    flutterProcessId      = $rt.flutterProcessId
    httpCheck             = $rt.httpCheck
    browserOpened         = $false
    cursorPreview         = $rt.cursorPreview
    externalBrowserOpened = $false
    runtimeAction         = $rt.action
    failures              = $rtFails
    skippedItems          = @('CURSOR_PREVIEW_NOT_REQUESTED_USE_OPEN')
    manualAcceptanceRoute = "$AppUrl"
    overallStatus         = $rt.overallStatus
  }
  if (-not $rt.ok) { exit 1 }
}

function Cmd-Open {
  $rt = Invoke-OpenApp
  $rtFails = @($rt.failures | Where-Object { $_ -ne $null -and "$_" -ne '' })
  Write-Report @{
    command               = 'open'
    startedAt             = $StartedAt
    changedFiles          = @()
    formatResult          = 'N/A'
    analyzeResult         = 'N/A'
    focusedTestsRun       = $false
    focusedPassed         = 0
    focusedFailed         = 0
    fullTestsRun          = $false
    fullPassed            = 0
    fullFailed            = 0
    functionsBuild        = 'N/A'
    rulesTests            = 'N/A'
    deployment            = 'N/A'
    runtimeStarted        = [bool]$rt.runtimeStarted
    port                  = $Port
    processId             = $rt.processId
    flutterProcessId      = $rt.flutterProcessId
    httpCheck             = $rt.httpCheck
    browserOpened         = $false
    openedInsideCursor    = [bool]$rt.openedInsideCursor
    cursorPreview         = $rt.cursorPreview
    cursorPreviewDetail   = $rt.cursorPreviewDetail
    externalBrowserOpened = [bool]$rt.externalBrowserOpened
    runtimeAction         = $rt.action
    runtimeLog            = $rt.logPath
    appShellDetail        = $rt.appShellDetail
    failures              = $rtFails
    skippedItems          = @()
    manualAcceptanceRoute = "$AppUrl"
    overallStatus         = $rt.overallStatus
  }
  Write-Output "APPLICATION_STATUS=$(if ($rt.httpCheck -eq 200) { 'RUNNING' } elseif ($rt.overallStatus -eq 'BLOCKED') { 'BLOCKED' } else { 'FAILED' })"
  if ($rt.httpCheck -eq 200) {
    Write-Output "APPLICATION_URL=$AppUrl"
  }
  Write-Output "PROCESS_ID=$($rt.processId)"
  Write-Output "HTTP_CHECK=$($rt.httpCheck)"
  Write-Output "CURSOR_PREVIEW=$($rt.cursorPreview)"
  Write-Output "OPENED_INSIDE_CURSOR=$($rt.openedInsideCursor)"
  Write-Output "EXTERNAL_BROWSER_OPENED=$($rt.externalBrowserOpened)"
  Write-Output "RUNTIME_LOG=$($rt.logPath)"
  if (-not $rt.ok -and $rt.overallStatus -ne 'PARTIAL') { exit 1 }
  if ($rt.overallStatus -eq 'PARTIAL') { exit 0 }
}

function Cmd-DeployFunction([string]$Name) {
  if ([string]::IsNullOrWhiteSpace($Name)) {
    Write-Error 'Usage: .\tool\cleanza.ps1 deploy-function <function-name>'
    exit 2
  }
  $build = Invoke-FunctionsBuild
  if ($build -like 'FAIL*') {
    Write-Report @{
      command = "deploy-function:$Name"; startedAt = $StartedAt; changedFiles = @()
      formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $false
      focusedPassed = 0; focusedFailed = 0; fullTestsRun = $false; fullPassed = 0; fullFailed = 0
      functionsBuild = $build; rulesTests = 'N/A'; deployment = 'SKIPPED_BUILD_FAIL'
      runtimeStarted = $false; port = $Port; failures = @($build); skippedItems = @()
      manualAcceptanceRoute = 'N/A'; overallStatus = 'FAIL'
    }
    exit 1
  }
  $out = & firebase deploy --only "functions:$Name" 2>&1
  $out | Out-Host
  $ok = $LASTEXITCODE -eq 0
  Write-Report @{
    command = "deploy-function:$Name"; startedAt = $StartedAt; changedFiles = @()
    formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $false
    focusedPassed = 0; focusedFailed = 0; fullTestsRun = $false; fullPassed = 0; fullFailed = 0
    functionsBuild = $build; rulesTests = 'N/A'
    deployment = $(if ($ok) { "OK functions:$Name" } else { "FAIL_EXIT_$LASTEXITCODE" })
    runtimeStarted = $false; port = $Port
    failures = $(if ($ok) { @() } else { @("deploy:$LASTEXITCODE") })
    skippedItems = @(); manualAcceptanceRoute = 'N/A'
    overallStatus = $(if ($ok) { 'PASS' } else { 'FAIL' })
  }
  if (-not $ok) { exit 1 }
}

function Cmd-DeployRules {
  $rulesRun = Invoke-FlutterTests @('test/unit/super_test_persona_firestore_rules_contract_test.dart')
  if ($rulesRun.result -like 'FAIL*') {
    Write-Report @{
      command = 'deploy-rules'; startedAt = $StartedAt; changedFiles = @()
      formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $rulesRun.ran
      focusedPassed = $rulesRun.passed; focusedFailed = $rulesRun.failed
      fullTestsRun = $false; fullPassed = 0; fullFailed = 0; functionsBuild = 'N/A'
      rulesTests = $rulesRun.result; deployment = 'SKIPPED_RULES_TEST_FAIL'
      runtimeStarted = $false; port = $Port; failures = @($rulesRun.result)
      skippedItems = @(); manualAcceptanceRoute = 'N/A'; overallStatus = 'FAIL'
    }
    exit 1
  }
  $out = & firebase deploy --only firestore:rules 2>&1
  $out | Out-Host
  $ok = $LASTEXITCODE -eq 0
  Write-Report @{
    command = 'deploy-rules'; startedAt = $StartedAt; changedFiles = @()
    formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $rulesRun.ran
    focusedPassed = $rulesRun.passed; focusedFailed = $rulesRun.failed
    fullTestsRun = $false; fullPassed = 0; fullFailed = 0; functionsBuild = 'N/A'
    rulesTests = $rulesRun.result
    deployment = $(if ($ok) { 'OK firestore:rules' } else { "FAIL_EXIT_$LASTEXITCODE" })
    runtimeStarted = $false; port = $Port
    failures = $(if ($ok) { @() } else { @("deploy:$LASTEXITCODE") })
    skippedItems = @('NO_EMULATOR_RULES_UNIT_TESTING_SUITE')
    manualAcceptanceRoute = 'N/A'
    overallStatus = $(if ($ok) { 'PARTIAL' } else { 'FAIL' })
  }
  if (-not $ok) { exit 1 }
}

function Cmd-Report {
  $latest = Join-Path $ResultsDir 'latest.txt'
  if (Test-Path $latest) {
    Get-Content $latest | Out-Host
  } else {
    Write-Output 'No .tool-results/latest.txt yet. Run status/quick/feature first.'
    exit 1
  }
}

function Cmd-SelfTest {
  $failures = @()
  if (-not (Test-Path $ManifestPath)) { $failures += 'manifest_missing' }
  Ensure-ResultsDir
  & $PSCommandPath status 2>&1 | Out-Host
  if (-not (Test-Path (Join-Path $ResultsDir 'latest.json'))) { $failures += 'report_not_written' }
  # Failure exit-code check: unknown feature must be non-zero
  & powershell -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath -Command feature -Arg1 '__no_such_feature__' 2>&1 | Out-Null
  if ($LASTEXITCODE -eq 0) { $failures += 'expected_nonzero_exit_on_bad_feature' }

  $status = if ($failures.Count -eq 0) { 'PASS' } else { 'FAIL' }
  Write-Report @{
    command = 'self-test'; startedAt = $StartedAt; changedFiles = @()
    formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $false
    focusedPassed = 0; focusedFailed = 0; fullTestsRun = $false; fullPassed = 0; fullFailed = 0
    functionsBuild = 'N/A'; rulesTests = 'N/A'; deployment = 'N/A'
    runtimeStarted = $false; port = $Port; failures = $failures; skippedItems = @()
    manualAcceptanceRoute = 'N/A'; overallStatus = $status
  }
  if ($status -eq 'FAIL') { exit 1 }
}

function Cmd-Help {
  @"
Cleanza control tool

  .\tool\cleanza.ps1 status
  .\tool\cleanza.ps1 quick
  .\tool\cleanza.ps1 feature <feature-key>   # verify + open app
  .\tool\cleanza.ps1 full
  .\tool\cleanza.ps1 open                    # ensure :5000 + Cursor Simple Browser (no OS browser)
  .\tool\cleanza.ps1 run                     # ensure :5000 (no preview)
  .\tool\cleanza.ps1 stop                    # stop recorded Cleanza server only
  .\tool\cleanza.ps1 functions-build
  .\tool\cleanza.ps1 deploy-function <name>
  .\tool\cleanza.ps1 deploy-rules
  .\tool\cleanza.ps1 deploy-functions-rules
  .\tool\cleanza.ps1 report
  .\tool\cleanza.ps1 self-test

Feature keys: see tool\cleanza_test_manifest.json
Reports: .tool-results\
"@ | Out-Host
}

switch ($Command) {
  'status' { Cmd-Status }
  'quick' { Cmd-Quick }
  'feature' { Cmd-Feature $Arg1 }
  'full' { Cmd-Full }
  'open' { Cmd-Open }
  'run' { Cmd-Run }
  'stop' { Cmd-Stop }
  'functions-build' {
    $r = Invoke-FunctionsBuild
    Write-Output "functionsBuild=$r"
    Write-Report @{
      command = 'functions-build'; startedAt = $StartedAt; changedFiles = @()
      formatResult = 'N/A'; analyzeResult = 'N/A'; focusedTestsRun = $false
      focusedPassed = 0; focusedFailed = 0; fullTestsRun = $false; fullPassed = 0; fullFailed = 0
      functionsBuild = $r; rulesTests = 'N/A'; deployment = 'N/A'
      runtimeStarted = $false; port = $Port
      failures = $(if ($r -like 'FAIL*') { @($r) } else { @() })
      skippedItems = @(); manualAcceptanceRoute = 'N/A'
      overallStatus = $(if ($r -like 'FAIL*') { 'FAIL' } else { 'PASS' })
    }
    if ($r -like 'FAIL*') { exit 1 }
  }
  'deploy-function' { Cmd-DeployFunction $Arg1 }
  'deploy-rules' { Cmd-DeployRules }
  'deploy-functions-rules' {
    Write-Error 'Refusing combined deploy without explicit names. Use deploy-function <name> and/or deploy-rules separately.'
    exit 2
  }
  'report' { Cmd-Report }
  'self-test' { Cmd-SelfTest }
  default { Cmd-Help }
}
