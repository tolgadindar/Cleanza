# Apply Firebase Storage CORS for Flutter Web uploads.
# Requires Google Cloud SDK (gsutil) and auth: gcloud auth login
#
# Usage (from cleanza/):
#   powershell -ExecutionPolicy Bypass -File scripts/configure-storage-cors.ps1

$ErrorActionPreference = "Stop"
$Bucket = "gs://cleanza-d4662.firebasestorage.app"
$CorsFile = Join-Path $PSScriptRoot "..\storage.cors.json"

Write-Host "Applying CORS from $CorsFile to $Bucket ..."
gsutil cors set $CorsFile $Bucket
Write-Host "Done. Verify with: gsutil cors get $Bucket"
