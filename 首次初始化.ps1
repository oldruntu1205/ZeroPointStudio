# ZeroPoint AI Studio - first-time setup on the new machine (idempotent, safe to re-run).
# Restores workspace junctions, creates the node shim, and fixes absolute paths.
# Usage: pwsh -NoProfile -ExecutionPolicy Bypass -File ".\首次初始化.ps1"
$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
Write-Host "[root] $root"

function Ensure-Dir([string]$p) { if (-not (Test-Path $p)) { New-Item -ItemType Directory -Force -Path $p | Out-Null } }
Ensure-Dir (Join-Path $root '.runtime\logs')
Ensure-Dir (Join-Path $root '.runtime\tmp')
Ensure-Dir (Join-Path $root '.runtime\bunCache')
Ensure-Dir (Join-Path $root '.runtime\nodeShim')

# ---- 1. bundled bun -------------------------------------------------------
$bun = Join-Path $root '.runtime\bun\bun.exe'
if (-not (Test-Path $bun)) { throw "bun.exe missing: $bun  (the archive must contain .runtime\bun\bun.exe)" }
Write-Host ("[bun ] " + (& $bun --version))

# ---- 2. node shim: make `node` resolve to bun (vite/build requires this) ---
$nodeShim = Join-Path $root '.runtime\nodeShim\node.exe'
if (-not (Test-Path $nodeShim)) {
  Copy-Item $bun $nodeShim -Force
  Write-Host "[node] shim created (copy of bun.exe)"
} else {
  Write-Host "[node] shim present"
}

# ---- 3. restore the 108 workspace junctions -------------------------------
$manifestPath = Join-Path $root '.runtime\linkManifest.json'
if (-not (Test-Path $manifestPath)) { throw "manifest missing: $manifestPath" }
$manifest = Get-Content $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

$created = 0; $ok = 0; $skipped = 0
foreach ($item in $manifest) {
  $linkPath = Join-Path $root $item.link
  $targetPath = Join-Path $root $item.target
  if (-not (Test-Path $targetPath)) { Write-Warning "target missing, skip: $($item.link)"; $skipped++; continue }
  if (Test-Path $linkPath) { $ok++; continue }
  if ([System.IO.Directory]::Exists($linkPath)) {
    # broken junction: rmdir WITHOUT /s so the target is never touched
    & cmd.exe /c "rmdir `"$linkPath`"" | Out-Null
  }
  $parent = Split-Path -Parent $linkPath
  Ensure-Dir $parent
  $r = & cmd.exe /c "mklink /J `"$linkPath`" `"$targetPath`""
  if ($LASTEXITCODE -eq 0) { $created++ } else { Write-Warning "mklink failed: $($item.link) -> $($item.target) :: $r"; $skipped++ }
}
Write-Host "[link] created=$created already-ok=$ok skipped=$skipped"

# ---- 4. absolute paths in data\settings.json ------------------------------
$settingsPath = Join-Path $root 'data\settings.json'
$oldRoot = 'H:\Toonflow'
if ((Test-Path $settingsPath) -and ($root.TrimEnd('\') -ine $oldRoot)) {
  $raw = Get-Content $settingsPath -Raw -Encoding UTF8
  if ($raw.Contains('H:\\Toonflow') -or $raw.Contains('H:/Toonflow')) {
    Copy-Item $settingsPath "$settingsPath.bak_pathchange" -Force
    $jsonEscaped = $root.Replace('\', '\\').TrimEnd('\\')
    $slashPath = $root.Replace('\', '/').TrimEnd('/')
    $raw = $raw.Replace('H:\\Toonflow', $jsonEscaped).Replace('H:/Toonflow', $slashPath)
    Set-Content -Path $settingsPath -Value $raw -Encoding UTF8 -NoNewline
    Write-Host "[data] settings.json paths rewritten to $root (backup: settings.json.bak_pathchange)"
  } else {
    Write-Host "[data] no absolute path rewrite needed"
  }
}

Write-Host ""
Write-Host "Setup done. Start the app with 启动服务.cmd"
