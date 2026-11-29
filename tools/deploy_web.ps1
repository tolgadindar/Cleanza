# Cleanza web deploy helper: builds ONE Flutter web bundle and publishes it to all
# three hosting sites together, so cleanza.com.tr, the app site and the admin
# site can never drift apart (admin-only deploys left cleanza.com.tr on an old
# build on 2026-10-04). Run by the owner; it asks before deploying.
#
#   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools\deploy_web.ps1
$ErrorActionPreference = 'Stop'
$project = 'cleanza-d4662'
$targets = 'hosting:landing,hosting:app,hosting:admin'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

$hash = (git rev-parse --short HEAD).Trim()
$dirty = (git status --porcelain -- lib functions pubspec.yaml web) | Out-String
if ($dirty.Trim().Length -gt 0) { $hash = "$hash+yerel-degisiklik" }
$buildId = "$hash $(Get-Date -Format 'dd.MM HH:mm')"

Write-Host "Firebase project : $project"
Write-Host "Deploy targets   : $targets"
Write-Host "Sürüm damgası    : $buildId"
Write-Host "Neden            : tek derleme üç siteye (cleanza.com.tr / app / admin) birlikte gider."
if ($dirty.Trim().Length -gt 0) {
  Write-Host "UYARI: commit edilmemiş lib/functions/web değişiklikleri var, damgaya +yerel-degisiklik eklendi." -ForegroundColor Yellow
}
$answer = Read-Host "Devam edilsin mi? (e = evet, h = hayır)"
if ($answer.Trim().ToLower() -notin @('e', 'evet', 'y', 'yes')) { Write-Host 'İptal edildi (cevap: ' $answer ').'; exit 1 }

flutter build web --release "--dart-define=CLEANZA_BUILD_ID=$buildId"
if ($LASTEXITCODE -ne 0) { throw 'flutter build başarısız, deploy yapılmadı.' }

firebase deploy --only $targets --project $project
if ($LASTEXITCODE -ne 0) { throw 'firebase deploy başarısız.' }

# Verify every site now serves the bundle we just built.
$localHash = (Get-FileHash 'build\web\main.dart.js' -Algorithm SHA256).Hash
foreach ($site in 'https://cleanza-d4662.web.app', 'https://cleanza-app-35ca2.web.app', 'https://cleanza-landing.web.app', 'https://www.cleanza.com.tr') {
  $tmp = New-TemporaryFile
  Invoke-WebRequest "$site/main.dart.js?v=$(Get-Random)" -OutFile $tmp -UseBasicParsing -Headers @{ 'Cache-Control' = 'no-cache' }
  $remote = (Get-FileHash $tmp -Algorithm SHA256).Hash
  Remove-Item $tmp
  if ($remote -eq $localHash) { Write-Host "OK    $site" -ForegroundColor Green }
  else { Write-Host "FARKLI $site (eski sürüm olabilir, 1 saat önbellek veya başka site)" -ForegroundColor Red }
}
Write-Host "Tarayıcıda Ctrl+Shift+R yapın; CRM menüsünün altında 'Sürüm: $buildId' görünmeli."
