Add-Type -AssemblyName System.Drawing

$outputDir = Join-Path (Get-Location) 'social-media\instagram\highlight-covers-v2'
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

$green = [System.Drawing.ColorTranslator]::FromHtml('#263D2B')
$amber = [System.Drawing.ColorTranslator]::FromHtml('#F2A000')
$softGreen = [System.Drawing.ColorTranslator]::FromHtml('#38533D')

function New-CoverCanvas {
  $bitmap = New-Object System.Drawing.Bitmap 1080, 1920
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear($green)
  $brush = New-Object System.Drawing.SolidBrush $softGreen
  $graphics.FillEllipse($brush, 260, 690, 560, 560)
  $brush.Dispose()
  $ring = New-Object System.Drawing.Pen $amber, 14
  $graphics.DrawEllipse($ring, 300, 730, 480, 480)
  $ring.Dispose()
  return @($bitmap, $graphics)
}

function Save-Cover($name, [scriptblock]$draw) {
  $canvas = New-CoverCanvas
  $bitmap = $canvas[0]
  $graphics = $canvas[1]
  $pen = New-Object System.Drawing.Pen $amber, 30
  $pen.StartCap = $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  & $draw $graphics $pen
  $path = Join-Path $outputDir ("highlight-{0}-1080x1920.png" -f $name)
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $pen.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}

Save-Cover 'basla' { param($g,$p)
  $points = [System.Drawing.Point[]]@((New-Object System.Drawing.Point 470,850),(New-Object System.Drawing.Point 470,1070),(New-Object System.Drawing.Point 650,960))
  $g.DrawPolygon($p,$points)
}
Save-Cover 'hizmetler' { param($g,$p)
  foreach($x in 410,550){ foreach($y in 830,970){ $g.DrawRectangle($p,$x,$y,110,110) } }
}
Save-Cover 'nasil-calisir' { param($g,$p)
  $g.DrawEllipse($p,380,830,80,80); $g.DrawEllipse($p,500,920,80,80); $g.DrawEllipse($p,620,1010,80,80)
  $g.DrawLine($p,455,900,510,940); $g.DrawLine($p,575,990,630,1030)
}
Save-Cover 'ustalar' { param($g,$p)
  $g.DrawLine($p,420,840,660,1080); $g.DrawLine($p,660,840,420,1080)
  $g.DrawLine($p,385,805,455,875); $g.DrawLine($p,625,1045,695,1115)
  $g.DrawLine($p,625,875,695,805); $g.DrawLine($p,385,1115,455,1045)
}
Save-Cover 'bolgeler' { param($g,$p)
  $g.DrawEllipse($p,455,820,170,170); $g.DrawLine($p,540,990,540,1100)
  $g.DrawLine($p,540,1100,475,1035); $g.DrawLine($p,540,1100,605,1035)
}
Save-Cover 'guven' { param($g,$p)
  $shield = [System.Drawing.Point[]]@((New-Object System.Drawing.Point 540,805),(New-Object System.Drawing.Point 690,860),(New-Object System.Drawing.Point 665,1035),(New-Object System.Drawing.Point 540,1120),(New-Object System.Drawing.Point 415,1035),(New-Object System.Drawing.Point 390,860))
  $g.DrawPolygon($p,$shield); $g.DrawLine($p,465,955,525,1015); $g.DrawLine($p,525,1015,625,900)
}
Save-Cover 'iletisim' { param($g,$p)
  $g.DrawArc($p,400,820,280,280,35,110); $g.DrawArc($p,400,820,280,280,215,110)
  $g.DrawLine($p,435,855,480,910); $g.DrawLine($p,600,1010,645,1065)
}

Get-ChildItem -LiteralPath $outputDir -Filter '*.png' | Sort-Object Name | Select-Object FullName,Length
