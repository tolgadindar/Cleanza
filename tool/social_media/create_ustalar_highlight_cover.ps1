Add-Type -AssemblyName System.Drawing

$output = Join-Path (Get-Location) 'social-media\instagram\highlights\06-ustalar-cover.png'
$forest = [System.Drawing.ColorTranslator]::FromHtml('#18392A')
$inner = [System.Drawing.ColorTranslator]::FromHtml('#2B4A34')
$amber = [System.Drawing.ColorTranslator]::FromHtml('#F2A000')
$white = [System.Drawing.ColorTranslator]::FromHtml('#FFFDF7')

$bitmap = [System.Drawing.Bitmap]::new(1080,1080)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
try {
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $graphics.Clear($forest)

  $innerBrush = [System.Drawing.SolidBrush]::new($inner)
  $amberBrush = [System.Drawing.SolidBrush]::new($amber)
  $whiteBrush = [System.Drawing.SolidBrush]::new($white)
  $borderPen = [System.Drawing.Pen]::new($amber,16)

  $graphics.FillEllipse($innerBrush,123,123,834,834)
  $graphics.DrawEllipse($borderPen,123,123,834,834)
  $graphics.FillEllipse($amberBrush,355,280,370,370)

  $labelFont = [System.Drawing.Font]::new('Arial',54,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)

  # Usta sembolü: merkezde çapraz çekiç ve anahtar.
  $toolPen = [System.Drawing.Pen]::new($inner,28)
  $toolPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $toolPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

  # Çekiç: sol alt -> sağ üst.
  $graphics.DrawLine($toolPen,455,545,600,400)
  $graphics.DrawLine($toolPen,575,370,650,445)
  $graphics.DrawLine($toolPen,598,367,666,435)

  # Anahtar: sağ alt -> sol üst; açık ağız ve sap halkası.
  $graphics.DrawLine($toolPen,625,545,500,420)
  $graphics.DrawArc($toolPen,448,352,96,96,35,250)
  $graphics.DrawEllipse($toolPen,596,516,54,54)

  $label = 'USTALAR'
  $labelSize = $graphics.MeasureString($label,$labelFont)
  $graphics.DrawString($label,$labelFont,$whiteBrush,540-($labelSize.Width/2),748)

  $bitmap.Save($output,[System.Drawing.Imaging.ImageFormat]::Png)
  $labelFont.Dispose(); $toolPen.Dispose()
  $innerBrush.Dispose(); $amberBrush.Dispose(); $whiteBrush.Dispose(); $borderPen.Dispose()
} finally {
  $graphics.Dispose(); $bitmap.Dispose()
}

Get-Item -LiteralPath $output | Select-Object FullName,Length
