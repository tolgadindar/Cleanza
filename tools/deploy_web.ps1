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

# Ağaçlanmış ikon fontları (MaterialIcons, CupertinoIcons) her derlemede yeniden
# üretilir ama adları sabittir. Eski "immutable" önbellekle saklanmış bir kopya
# yeni ikonları (ör. Ürünler sekmesi) içermez ve tarayıcı onu sunucuya sormadan
# kullanır. Font adına içerik özeti ekleyip FontManifest.json'u güncelliyoruz;
# manifest no-cache sunulduğu için tarayıcı yeni adı görür ve fontu indirir.
$fontManifest = 'build\web\assets\FontManifest.json'
$manifestText = [IO.File]::ReadAllText((Resolve-Path $fontManifest))
foreach ($m in [regex]::Matches($manifestText, '"asset":"([^"]+\.(otf|ttf))"')) {
  $rel = $m.Groups[1].Value
  $src = Join-Path 'build\web\assets' ($rel -replace '/', '\')
  if (-not (Test-Path $src)) { throw "FontManifest dosyası bulunamadı: $rel" }
  $short = (Get-FileHash $src -Algorithm SHA256).Hash.Substring(0, 10).ToLower()
  $ext = [IO.Path]::GetExtension($rel)
  $newRel = $rel.Substring(0, $rel.Length - $ext.Length) + ".$short$ext"
  Copy-Item $src (Join-Path 'build\web\assets' ($newRel -replace '/', '\')) -Force
  $manifestText = $manifestText.Replace('"asset":"' + $rel + '"', '"asset":"' + $newRel + '"')
}
[IO.File]::WriteAllText((Resolve-Path $fontManifest), $manifestText, (New-Object Text.UTF8Encoding $false))
Write-Host "Font adları sürümlendi: $manifestText"

firebase deploy --only $targets --project $project
if ($LASTEXITCODE -ne 0) { throw 'firebase deploy başarısız.' }

# Verify every site now serves the bundle we just built.
$localHash = (Get-FileHash 'build\web\main.dart.js' -Algorithm SHA256).Hash
# landing (cleanza.com.tr) serves web-landing/out (Next.js), not this bundle - firebase.json; only check build/web sites.
foreach ($site in 'https://app.cleanza.com.tr', 'https://cleanza-d4662.web.app', 'https://cleanza-app-35ca2.web.app') {
  $tmp = New-TemporaryFile
  Invoke-WebRequest "$site/main.dart.js?v=$(Get-Random)" -OutFile $tmp -UseBasicParsing -Headers @{ 'Cache-Control' = 'no-cache' }
  $remote = (Get-FileHash $tmp -Algorithm SHA256).Hash
  Remove-Item $tmp
  if ($remote -eq $localHash) { Write-Host "OK    $site" -ForegroundColor Green }
  else { Write-Host "FARKLI $site (eski sürüm olabilir, 1 saat önbellek veya başka site)" -ForegroundColor Red }
}
Write-Host "Tarayıcıda Ctrl+Shift+R yapın; CRM menüsünün altında 'Sürüm: $buildId' görünmeli."
