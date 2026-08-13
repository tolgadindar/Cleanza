param(
  [Parameter(Mandatory = $true)][string]$InputPath,
  [Parameter(Mandatory = $true)][string]$OutputPath
)

Add-Type -AssemblyName System.Drawing

$source = [System.Drawing.Image]::FromFile($InputPath)
try {
  $canvas = New-Object System.Drawing.Bitmap 1152, 1440
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($canvas)
    try {
      $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#263D2B'))
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $x = [int]((1152 - $source.Width) / 2)
      $graphics.DrawImage($source, $x, 0, $source.Width, $source.Height)
    }
    finally {
      $graphics.Dispose()
    }

    $final = New-Object System.Drawing.Bitmap 1080, 1350
    try {
      $finalGraphics = [System.Drawing.Graphics]::FromImage($final)
      try {
        $finalGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $finalGraphics.DrawImage($canvas, 0, 0, 1080, 1350)
      }
      finally {
        $finalGraphics.Dispose()
      }
      $final.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    finally {
      $final.Dispose()
    }
  }
  finally {
    $canvas.Dispose()
  }
}
finally {
  $source.Dispose()
}
