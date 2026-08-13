# Stop only Cleanza localhost Flutter/Dart processes on port 5000.
[CmdletBinding()]
param(
  [string]$RepoRoot = 'C:\Cleanza\cleanza_phase2_clean',
  [int]$Port = 5000,
  [switch]$Quiet
)

function Write-CleanzaLog {
  param([string]$Message)
  if (-not $Quiet) {
    Write-Host $Message
  }
}

function Get-CleanzaPortListeners {
  param([int]$ListenPort)
  $rows = @(netstat -ano | Select-String ":$ListenPort\s")
  $pids = @()
  foreach ($row in $rows) {
    if ($row -match 'LISTENING\s+(\d+)\s*$') {
      $pids += [int]$Matches[1]
    }
  }
  return @($pids | Select-Object -Unique)
}

function Get-CleanzaProcessInfo {
  param([int]$ProcessId)
  try {
    $process = Get-Process -Id $ProcessId -ErrorAction Stop
    $path = $null
    try { $path = $process.Path } catch { }
    $commandLine = ''
    try {
      $cim = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction SilentlyContinue
      $commandLine = [string]$cim.CommandLine
    } catch { }
    return [pscustomobject]@{
      Pid         = $ProcessId
      ProcessName = $process.ProcessName
      Path        = $path
      CommandLine = $commandLine
    }
  } catch {
    return [pscustomobject]@{
      Pid         = $ProcessId
      ProcessName = 'unknown'
      Path        = $null
      CommandLine = ''
    }
  }
}

function Test-CleanzaWebProcess {
  param(
    [int]$ProcessId,
    [string]$WorktreeRoot,
    [int]$ListenPort
  )
  $info = Get-CleanzaProcessInfo -ProcessId $ProcessId
  $blob = "$($info.ProcessName) $($info.Path) $($info.CommandLine)".ToLowerInvariant()
  if ($blob -notmatch 'dart|flutter|cmd') {
    return $false
  }
  if ($info.CommandLine -match '(?i)cleanza' -or
      $info.CommandLine -match "--web-port=$ListenPort" -or
      $info.CommandLine -match [regex]::Escape($WorktreeRoot)) {
    return $true
  }
  if ($info.ProcessName -match 'dart' -and (Get-CleanzaPortListeners -ListenPort $ListenPort) -contains $ProcessId) {
    return $true
  }
  if ($info.ProcessName -match 'cmd' -and $info.CommandLine -match '(?i)flutter' -and
      ($info.CommandLine -match '(?i)cleanza' -or $info.CommandLine -match "--web-port=$ListenPort")) {
    return $true
  }
  return $false
}

function Stop-CleanzaProcessTree {
  param(
    [int]$ProcessId,
    [string]$WorktreeRoot,
    [int]$ListenPort
  )
  if (-not (Test-CleanzaWebProcess -ProcessId $ProcessId -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort)) {
    return $false
  }
  Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" -ErrorAction SilentlyContinue |
    ForEach-Object {
      [void](Stop-CleanzaProcessTree -ProcessId ([int]$_.ProcessId) -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort)
    }
  try {
    Stop-Process -Id $ProcessId -Force -ErrorAction Stop
    Write-CleanzaLog "Stopped Cleanza process PID $ProcessId"
    return $true
  } catch {
    Write-CleanzaLog "Failed to stop PID ${ProcessId}: $($_.Exception.Message)"
    return $false
  }
}

function Stop-CleanzaLocalDev {
  param(
    [string]$WorktreeRoot = $RepoRoot,
    [int]$ListenPort = $Port
  )

  $stopped = @()
  $statePath = Join-Path $WorktreeRoot '.tool-results\runtime\cleanza-local-launcher.json'
  if (Test-Path $statePath) {
    try {
      $state = Get-Content $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
      foreach ($candidate in @($state.flutterProcessId, $state.dartProcessId)) {
        if ($candidate -and [int]$candidate -gt 0) {
          if (Stop-CleanzaProcessTree -ProcessId ([int]$candidate) -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort) {
            $stopped += [int]$candidate
          }
        }
      }
    } catch { }
  }

  foreach ($listenerPid in @(Get-CleanzaPortListeners -ListenPort $ListenPort)) {
    $info = Get-CleanzaProcessInfo -ProcessId $listenerPid
    Write-CleanzaLog "Port $ListenPort listener PID $($info.Pid) ($($info.ProcessName))"
    if (Test-CleanzaWebProcess -ProcessId $listenerPid -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort) {
      if (Stop-CleanzaProcessTree -ProcessId $listenerPid -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort) {
        $stopped += $listenerPid
      }
    } else {
      Write-CleanzaLog "Port $ListenPort held by unrelated PID $listenerPid - not stopping."
    }
  }

  Start-Sleep -Seconds 2
  return @($stopped | Select-Object -Unique)
}

function Ensure-CleanzaPortFree {
  param(
    [string]$WorktreeRoot = $RepoRoot,
    [int]$ListenPort = $Port
  )

  $listeners = @(Get-CleanzaPortListeners -ListenPort $ListenPort)
  if ($listeners.Count -eq 0) {
    Write-CleanzaLog "Port $ListenPort is free."
    return $true
  }

  foreach ($listenerPid in $listeners) {
    $info = Get-CleanzaProcessInfo -ProcessId $listenerPid
    Write-CleanzaLog "Port $ListenPort still occupied by PID $listenerPid ($($info.ProcessName))"
    if (Test-CleanzaWebProcess -ProcessId $listenerPid -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort) {
      [void](Stop-CleanzaProcessTree -ProcessId $listenerPid -WorktreeRoot $WorktreeRoot -ListenPort $ListenPort)
    } else {
      Write-CleanzaLog "Refusing to kill unrelated PID $listenerPid on port $ListenPort."
      return $false
    }
  }

  Start-Sleep -Seconds 2
  $remaining = @(Get-CleanzaPortListeners -ListenPort $ListenPort)
  if ($remaining.Count -eq 0) {
    Write-CleanzaLog "Port $ListenPort is free."
    return $true
  }

  Write-CleanzaLog "Port $ListenPort is still occupied by: $($remaining -join ', ')"
  return $false
}

if ($MyInvocation.InvocationName -ne '.') {
  if (-not (Test-Path $RepoRoot)) {
    Write-Error "Canonical worktree missing: $RepoRoot"
    exit 1
  }
  $stopped = @(Stop-CleanzaLocalDev -WorktreeRoot $RepoRoot -ListenPort $Port)
  if (-not (Ensure-CleanzaPortFree -WorktreeRoot $RepoRoot -ListenPort $Port)) {
    exit 1
  }
  Write-CleanzaLog ("Cleanza local development stopped. Freed port {0}. Stopped PIDs: {1}" -f $Port, ($(if ($stopped.Count) { $stopped -join ', ' } else { 'none' })))
}
