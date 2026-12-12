# Reusable, isolated StudyFlow sidecar build. Never modifies the original ZHSDesktop.
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
# Never modify the installed pip package or original ZHSDesktop.
$stage = Join-Path $PSScriptRoot '..\build\zhs-stage'
python -m studyflow.services.zhs_upstream_patch prepare $stage
if ($LASTEXITCODE -ne 0) { throw 'Reviewed upstream ZHS sources do not match this installation' }
$flags = @('--noconfirm','--clean','--onefile','--console',
  '--name','studyflow-bridge','--paths','src','--paths',$stage,
  '--collect-all','keyring','--collect-all','zhs','--copy-metadata','zhs',
  # keyring's optional test suite is not a runtime credential backend.
  # Keep all actual keyring backends; exclude only bundled test code.
  '--exclude-module','keyring.testing','--exclude-module','pytest',
  '--exclude-module','studyflow.platforms.ucampus.fabricated_transport',
  '--exclude-module','studyflow.platforms.ucampus.fabricated_runner',
  '--exclude-module','studyflow.platforms.ucampus.fabricated_heartbeat',
  '--exclude-module','studyflow.services.ucampus_fabricated_bridge',
  '--add-data',"$((Resolve-Path 'legacy/yuketang/main.py').Path);legacy/yuketang",
  '--add-data',"$((Resolve-Path 'legacy/yuketang/exe_entry.py').Path);legacy/yuketang",
  '--add-data',"$((Resolve-Path 'legacy/zhidao').Path);legacy/zhidao",
  '--hidden-import','dotenv','--hidden-import','websocket',
  '--distpath','packaging/sidecar','--workpath','build/pyinstaller',
  '--specpath','build/specs','packaging/bridge_entry.py')
$previousPythonPath = $env:PYTHONPATH
$env:PYTHONPATH = "$stage" + $(if ($previousPythonPath) { ";$previousPythonPath" } else { "" })
try {
  python -m PyInstaller @flags
  if ($LASTEXITCODE -ne 0) { throw 'Standalone Zhidao sidecar build failed' }
} finally {
  if ($null -eq $previousPythonPath) { Remove-Item Env:PYTHONPATH -ErrorAction SilentlyContinue }
  else { $env:PYTHONPATH = $previousPythonPath }
}

$bridge = Join-Path $PSScriptRoot '..\packaging\sidecar\studyflow-bridge.exe'
if (-not (Test-Path -LiteralPath $bridge -PathType Leaf)) {
  throw 'Standalone StudyFlow sidecar is missing'
}
& $bridge --zhidao-env-check
if ($LASTEXITCODE -ne 0) { throw 'Frozen ZHS 0.1.5 import and dependency check failed' }
& $bridge --zhidao-login-env-check
if ($LASTEXITCODE -ne 0) { throw 'Frozen ZHS fresh-profile login initialization failed' }
& $bridge --yuketang-env-check
if ($LASTEXITCODE -ne 0) { throw 'Frozen original Rain Classroom imports and configuration check failed' }
function Invoke-JsonlProbe([string]$requestJson) {
  $lines = @($requestJson | & $bridge)
  if ($LASTEXITCODE -ne 0) { throw 'Frozen StudyFlow JSONL IPC process failed' }
  if ($lines.Count -ne 1) { throw 'Frozen StudyFlow JSONL IPC must emit exactly one response line' }
  try { return ($lines[0] | ConvertFrom-Json -ErrorAction Stop) }
  catch { throw 'Frozen StudyFlow JSONL IPC returned invalid JSON' }
}

$ping = Invoke-JsonlProbe '{"id":"packaging-probe","version":1,"operation":"ping"}'
if ($ping.id -cne 'packaging-probe' -or -not $ping.ok -or $ping.data.service -cne 'studyflow') {
  throw 'Frozen StudyFlow ping contract mismatch'
}

# Confirm the packaged socket diagnostic dependencies without network access,
# account lookup, or resurrecting the retired ucampus.heartbeat.* IPC.
& $bridge --ucampus-socket-env-check
if ($LASTEXITCODE -ne 0) {
  throw 'Frozen UCampus read-only Socket.IO diagnostic dependency check failed'
}
$oldPulse = Invoke-JsonlProbe '{"id":"packaging-ucampus-retired","version":1,"operation":"ucampus.heartbeat.capabilities"}'
if ($oldPulse.id -cne 'packaging-ucampus-retired' -or $oldPulse.ok -or
    $oldPulse.error -cne 'UNKNOWN_OPERATION') {
  throw 'Retired UCampus local pulse IPC was unexpectedly restored'
}
$oldFabricated = Invoke-JsonlProbe '{"id":"packaging-ucampus-fab-retired","version":1,"operation":"ucampus.fabricated.capabilities"}'
if ($oldFabricated.id -cne 'packaging-ucampus-fab-retired' -or $oldFabricated.ok -or
    $oldFabricated.error -cne 'UNSUPPORTED_OPERATION') {
  throw 'Retired UCampus fabricated IPC was unexpectedly accepted'
}
# The retired official player must not remain callable in the frozen sidecar.
$oldPlayer = Invoke-JsonlProbe '{"id":"packaging-player-retired","version":1,"operation":"zhidao.player.settings.get"}'
if ($oldPlayer.id -cne 'packaging-player-retired' -or $oldPlayer.ok -or
    $oldPlayer.error -cne 'UNKNOWN_OPERATION') {
  throw 'Retired official player IPC was unexpectedly restored'
}

# Verify every retired UCampus fabricated operation is absent from the frozen sidecar.
# These probes use synthetic identifiers and never contact the UCampus service.
$retiredUCampusOperations = @(
  'ucampus.fabricated.capabilities',
  'ucampus.fabricated.start',
  'ucampus.fabricated.status',
  'ucampus.fabricated.history',
  'ucampus.fabricated.pause',
  'ucampus.fabricated.resume',
  'ucampus.fabricated.stop'
)
foreach ($operation in $retiredUCampusOperations) {
  $request = @{
    id = 'packaging-ucampus-fabricated-retired'
    version = 1
    operation = $operation
    course_id = 'course-v2:packaging-probe'
    unit_id = 'unit-packaging-probe'
    run_id = '0123456789abcdef0123456789abcdef'
    enabled = $false
  } | ConvertTo-Json -Compress
  $response = Invoke-JsonlProbe $request
  if ($response.id -cne 'packaging-ucampus-fabricated-retired' -or
      $response.ok -or $response.error -cne 'UNKNOWN_OPERATION') {
    throw "Retired UCampus fabricated IPC was unexpectedly restored: $operation"
  }
}
# Isolate the probe from any settings already present on the build machine.
$oldYktHome = $env:YKT_HOME
$probeHome = Join-Path $env:TEMP ('studyflow-ykt-probe-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $probeHome -Force | Out-Null
try {
  $env:YKT_HOME = $probeHome
  $ykt = Invoke-JsonlProbe '{"id":"packaging-yuketang-settings","version":1,"operation":"yuketang.settings.get"}'
  $expectedFields = @(
    'video_speed','heartbeat_interval','max_concurrent_videos','completion_threshold',
    'skip_completed','use_concurrent','test_mode','test_video_count','auto_richtext',
    'debug','richtext_stay_seconds','richtext_skip_delay'
  )
  if ($ykt.id -cne 'packaging-yuketang-settings' -or -not $ykt.ok) {
    throw 'Frozen Rain Classroom settings JSONL contract failed'
  }
  foreach ($field in $expectedFields) {
    if ($ykt.data.PSObject.Properties.Name -notcontains $field) {
      throw "Frozen Rain Classroom setting is missing: $field"
    }
  }
} finally {
  if ($null -eq $oldYktHome) { Remove-Item Env:YKT_HOME -ErrorAction SilentlyContinue }
  else { $env:YKT_HOME = $oldYktHome }
  Remove-Item -LiteralPath $probeHome -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host '[READY] Frozen ZHS, Rain Classroom, UCampus read-only diagnostics, JSONL output and settings verified without server access.'
