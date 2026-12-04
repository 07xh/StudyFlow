$ErrorActionPreference = 'Stop'
$previousConfig = $env:STUDYFLOW_TAURI_CONFIG
$env:STUDYFLOW_TAURI_CONFIG = 'src-tauri/tauri.prototype-2030.conf.json'
try {
  & (Join-Path $PSScriptRoot 'build-windows.ps1')
  if ($LASTEXITCODE -ne 0) { throw 'StudyFlow 2.0.30 prototype Windows package failed' }
} finally {
  if ($null -eq $previousConfig) { Remove-Item Env:STUDYFLOW_TAURI_CONFIG -ErrorAction SilentlyContinue }
  else { $env:STUDYFLOW_TAURI_CONFIG = $previousConfig }
}
