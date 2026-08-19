param(
  [Parameter(Mandatory = $true)][string]$InputPath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$source = [System.Drawing.Bitmap]::FromFile((Resolve-Path $InputPath))
$transparent = New-Object System.Drawing.Bitmap($source.Width, $source.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$minX = $source.Width
$minY = $source.Height
$maxX = 0
$maxY = 0

for ($y = 0; $y -lt $source.Height; $y++) {
  for ($x = 0; $x -lt $source.Width; $x++) {
    $pixel = $source.GetPixel($x, $y)
    $keyStrength = [Math]::Min($pixel.R, $pixel.B) - $pixel.G
    $alpha = 255 - [Math]::Max(0, [Math]::Min(255, [int](($keyStrength - 18) * 5.5)))
    if ($alpha -lt 8) { $alpha = 0 }
    if ($alpha -eq 0) {
      $transparent.SetPixel($x, $y, [System.Drawing.Color]::Transparent)
    } else {
      $transparent.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($alpha, $pixel.R, $pixel.G, $pixel.B))
      if ($alpha -gt 24) {
        $minX = [Math]::Min($minX, $x)
        $minY = [Math]::Min($minY, $y)
        $maxX = [Math]::Max($maxX, $x)
        $maxY = [Math]::Max($maxY, $y)
      }
    }
  }
}

$destination = Join-Path (Resolve-Path '.').Path 'assets\images\cleanza-logo.png'
$contentWidth = $maxX - $minX + 1
$contentHeight = $maxY - $minY + 1
$padding = [int]([Math]::Ceiling([Math]::Max($contentWidth, $contentHeight) * 0.06))
$canvasSize = [Math]::Max($contentWidth, $contentHeight) + (2 * $padding)
$canvas = New-Object System.Drawing.Bitmap($canvasSize, $canvasSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$graphics = [System.Drawing.Graphics]::FromImage($canvas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$targetX = [int](($canvasSize - $contentWidth) / 2)
$targetY = [int](($canvasSize - $contentHeight) / 2)
$sourceRect = New-Object System.Drawing.Rectangle($minX, $minY, $contentWidth, $contentHeight)
$targetRect = New-Object System.Drawing.Rectangle($targetX, $targetY, $contentWidth, $contentHeight)
$graphics.DrawImage($transparent, $targetRect, $sourceRect, [System.Drawing.GraphicsUnit]::Pixel)
$canvas.Save($destination, [System.Drawing.Imaging.ImageFormat]::Png)
$source.Dispose()
$transparent.Dispose()
$graphics.Dispose()
$canvas.Dispose()

Copy-Item -LiteralPath $destination -Destination 'web-landing\public\cleanza-logo.png' -Force
Copy-Item -LiteralPath $destination -Destination 'web-admin\public\cleanza-logo.png' -Force
