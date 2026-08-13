param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutputPath,
  [string]$Background = '#263D2B'
)

Add-Type -AssemblyName System.Drawing

$source = [System.Drawing.Image]::FromFile($InputPath)
try {
  $canvas = New-Object System.Drawing.Bitmap 1080, 1350
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($canvas)
    try {
      $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml($Background))
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality

      $maxWidth = 900
      $maxHeight = 1125
      $scale = [Math]::Min($maxWidth / $source.Width, $maxHeight / $source.Height)
      $targetWidth = [int][Math]::Round($source.Width * $scale)
      $targetHeight = [int][Math]::Round($source.Height * $scale)
      $x = [int]((1080 - $targetWidth) / 2)
      $y = [int]((1350 - $targetHeight) / 2)
      $graphics.DrawImage($source, $x, $y, $targetWidth, $targetHeight)
    }
    finally {
      $graphics.Dispose()
    }
    $canvas.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
  }
  finally {
    $canvas.Dispose()
  }
}
finally {
  $source.Dispose()
}
