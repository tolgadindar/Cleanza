Add-Type -AssemblyName System.Drawing

$output = Join-Path (Get-Location) 'social-media\instagram\highlight-stories-v2'
New-Item -ItemType Directory -Path $output -Force | Out-Null
$logoPath = 'C:\Users\qwerty\Downloads\Welcoming Emblem Logo for Cleanza (1).png'

$forest = [System.Drawing.ColorTranslator]::FromHtml('#263D2B')
$soft = [System.Drawing.ColorTranslator]::FromHtml('#38533D')
$amber = [System.Drawing.ColorTranslator]::FromHtml('#F2A000')
$cream = [System.Drawing.ColorTranslator]::FromHtml('#FFFDF7')
$muted = [System.Drawing.ColorTranslator]::FromHtml('#EDE7DA')

$stories = @(
  @{ File='01-basla-cleanza-nedir'; Eyebrow='BAŞLA'; Title="Güvenilir hizmet,`ntek platform"; Body='Cleanza, ihtiyacını doğru ustalarla buluşturan; teklif, süreç ve tamamlanma adımlarını tek yerde takip etmeni sağlayan hizmet platformudur.'; Cta='Hizmet talebini oluştur'; Url='cleanza.com.tr'; Icon='01' },
  @{ File='02-basla-ilk-adim'; Eyebrow='BAŞLA'; Title="İlk adım çok basit"; Body="İhtiyacını seç`nDetayları ve uygun zamanı paylaş`nTalebini yayınla"; Note='Doğru bilgi, ustanın doğru teklif vermesini sağlar.'; Cta='Şimdi başla'; Url='cleanza.com.tr' },
  @{ File='03-hizmetler-kategoriler'; Eyebrow='HİZMETLER'; Title='15 ana kategori, tek platform'; Body="Temizlik • Su Tesisatı • Elektrik`nBoya-Badana • Montaj • Tadilat`nBeyaz Eşya • Kombi-Klima • Peyzaj`nKapı-Pencere • İlaçlama • Periyodik Bakım`nÇilingir • Demir Doğrama • Su Arıtma"; Cta='İhtiyacını seç'; Url='cleanza.com.tr'; Icon='15' },
  @{ File='04-hizmetler-dogru-talep'; Eyebrow='HİZMETLER'; Title='Doğru teklif, doğru detayla başlar'; Body='Fotoğraf, ölçü, erişim, tarih ve hizmet kapsamını net paylaş. Ustalar işi görmeden sürpriz yaşamadan daha doğru teklif hazırlasın.'; Cta='Talebini detaylandır'; Url='cleanza.com.tr'; Icon='OK' },
  @{ File='05-nasil-calisir-akis'; Eyebrow='NASIL ÇALIŞIR'; Title='İhtiyaçtan tamamlanmaya'; Body="Talebini oluştur`nUygun teklifleri değerlendir`nHizmet sürecini takip et`nÇalışmayı kontrol et ve onayla"; Cta='Süreci keşfet'; Url='cleanza.com.tr' },
  @{ File='06-nasil-calisir-teklif'; Eyebrow='NASIL ÇALIŞIR'; Title='Teklifi yalnızca fiyata göre seçme'; Body="Kapsamı • Süreyi • Malzemeyi`nUstanın profilini • Çalışma koşullarını`nbirlikte değerlendir."; Note='En ucuz teklif değil, ihtiyacına en uygun teklif önemlidir.'; Cta='Bilinçli seçim yap'; Url='cleanza.com.tr'; Icon='TL' },
  @{ File='07-ustalar-neden-cleanza'; Eyebrow='USTALAR'; Title='İşini sen seç, teklifini sen ver'; Body="Uzmanlığına ve bölgene uygun talepleri gör.`nFiyatını ve çalışma koşullarını kendin belirle.`nSüreci tek yerden takip et."; Cta='Usta avantajlarını gör'; Url='cleanza.com.tr'; Icon='U' },
  @{ File='08-ustalar-on-basvuru'; Eyebrow='USTALAR'; Title="İzmir'de sınırlı usta kontenjanı"; Body='15 ana hizmet kategorisinde ön başvurular açık. Başvurular uzmanlık, deneyim, doğrulama, belge gereksinimi ve hizmet bölgesine göre değerlendirilir.'; Note='Başvuru, kabul veya iş garantisi vermez.'; Cta='Yalnızca webden başvur'; Url='cleanza.com.tr' },
  @{ File='09-bolgeler-izmir'; Eyebrow='BÖLGELER'; Title='Başlangıç noktamız İzmir'; Body='Kontrollü açılış döneminde hizmet erişimi ilçe, kategori ve uygun usta kapasitesine göre yönetilir.'; Cta='Aktif bölgeleri kontrol et'; Url='cleanza.com.tr'; Icon='İZ' },
  @{ File='10-bolgeler-uygunluk'; Eyebrow='BÖLGELER'; Title='Her kategori her bölgede aynı anda açılmaz'; Body='Müşteri talebi ve usta kapasitesi dengelendikçe bölgeler kontrollü şekilde aktif edilir. Böylece hizmet kalitesi korunur.'; Cta='Bölgeni seç'; Url='cleanza.com.tr'; Icon='IZ' },
  @{ File='11-guven-dogrulama'; Eyebrow='GÜVEN'; Title='Doğrulama, doğru eşleşmenin temelidir'; Body='Telefon ve profil bilgileri doğrulanır. Usta başvuruları kategoriye göre deneyim ve gerekli belge kriterleriyle değerlendirilir.'; Cta='Güvenli süreci incele'; Url='cleanza.com.tr'; Icon='OK' },
  @{ File='12-guven-adres-surec'; Eyebrow='GÜVEN'; Title='Adresin herkese açık değildir'; Body='Tam adres, gerekli seçim ve süreç koşulları tamamlanmadan ustalara gösterilmez. Çalışma adımları ve tamamlanma süreci kayıtlı ilerler.'; Cta='Kontrol sende'; Url='cleanza.com.tr'; Icon='A' },
  @{ File='13-iletisim-kanallar'; Eyebrow='İLETİŞİM'; Title='Bize ulaşın'; Body="Telefon  0850 303 12 35`nWhatsApp  0544 199 50 35`nE-posta  info@cleanza.com.tr"; Cta='Web sitemizi ziyaret et'; Url='cleanza.com.tr'; Icon='T' },
  @{ File='14-iletisim-destek'; Eyebrow='İLETİŞİM'; Title='Sorunuzu doğru kanaldan iletin'; Body='Hizmet talebi ve usta ön başvurusu yalnızca web sitesi üzerinden yapılır. Bilgi ve destek için iletişim kanallarımızı kullanabilirsiniz.'; Cta='Resmî adres'; Url='www.cleanza.com.tr'; Icon='@' }
)

function Fit-Font([System.Drawing.Graphics]$g, [string]$text, [string]$family, [float]$start, [float]$min, [float]$maxWidth, [float]$maxHeight, [System.Drawing.FontStyle]$style) {
  for ($size=$start; $size -ge $min; $size-=2) {
    $font = New-Object System.Drawing.Font($family,$size,$style,[System.Drawing.GraphicsUnit]::Pixel)
    $measured = $g.MeasureString($text,$font,[int]$maxWidth)
    if ($measured.Width -le $maxWidth -and $measured.Height -le $maxHeight) { return $font }
    $font.Dispose()
  }
  return New-Object System.Drawing.Font($family,$min,$style,[System.Drawing.GraphicsUnit]::Pixel)
}

$logo = [System.Drawing.Image]::FromFile($logoPath)
try {
  foreach ($story in $stories) {
    $bmp = New-Object System.Drawing.Bitmap 1080,1920
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
      $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
      $g.Clear($cream)

      $greenBrush = New-Object System.Drawing.SolidBrush $forest
      $softBrush = New-Object System.Drawing.SolidBrush $soft
      $amberBrush = New-Object System.Drawing.SolidBrush $amber
      $creamBrush = New-Object System.Drawing.SolidBrush $cream
      $mutedBrush = New-Object System.Drawing.SolidBrush $muted
      $border = New-Object System.Drawing.Pen $forest,18
      $accentPen = New-Object System.Drawing.Pen $amber,8

      $g.DrawRectangle($border,42,42,996,1836)
      $g.FillRectangle($greenBrush,42,42,996,220)
      $g.DrawImage($logo,96,72,190,190)

      $eyebrowFont = [System.Drawing.Font]::new('Arial',38,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
      $g.DrawString($story.Eyebrow,$eyebrowFont,$creamBrush,330,105)
      $g.DrawString('CLEANZA',$eyebrowFont,$amberBrush,330,160)

      $g.FillRectangle($amberBrush,105,330,120,12)
      $titleFont = Fit-Font $g $story.Title 'Arial' 72 48 870 260 ([System.Drawing.FontStyle]::Bold)
      $titleRect = New-Object System.Drawing.RectangleF 105,385,870,260
      $g.DrawString($story.Title,$titleFont,$greenBrush,$titleRect)
      $g.DrawLine($accentPen,105,675,975,675)

      $bodyFont = Fit-Font $g $story.Body 'Arial' 46 34 870 590 ([System.Drawing.FontStyle]::Regular)
      $bodyRect = New-Object System.Drawing.RectangleF 105,750,870,590
      if ($story.File -eq '13-iletisim-kanallar') {
        $contactPen = [System.Drawing.Pen]::new($amber,8)
        $contactFont = [System.Drawing.Font]::new('Arial',43,[System.Drawing.FontStyle]::Regular,[System.Drawing.GraphicsUnit]::Pixel)

        $symbolFont = [System.Drawing.Font]::new('Segoe UI Symbol',72,[System.Drawing.FontStyle]::Regular,[System.Drawing.GraphicsUnit]::Pixel)
        $smallSymbolFont = [System.Drawing.Font]::new('Segoe UI Symbol',46,[System.Drawing.FontStyle]::Regular,[System.Drawing.GraphicsUnit]::Pixel)

        # Telefon: evrensel ahize simgesi.
        $g.DrawString('☎',$symbolFont,$amberBrush,113,750)
        $g.DrawString('0850 303 12 35',$contactFont,$softBrush,245,778)

        # WhatsApp: konuşma balonu ve telefon işareti.
        $g.DrawEllipse($contactPen,120,920,92,92)
        $g.DrawLine($contactPen,139,998,126,1025)
        $g.DrawLine($contactPen,126,1025,158,1010)
        $g.DrawString('☎',$smallSymbolFont,$amberBrush,140,937)
        $g.DrawString('0544 199 50 35',$contactFont,$softBrush,245,932)

        # E-posta: zarf ve kapak çizgileri.
        $g.DrawRectangle($contactPen,120,1080,94,66)
        $g.DrawLine($contactPen,120,1080,167,1118)
        $g.DrawLine($contactPen,214,1080,167,1118)
        $g.DrawString('info@cleanza.com.tr',$contactFont,$softBrush,245,1082)

        $contactPen.Dispose(); $contactFont.Dispose(); $symbolFont.Dispose(); $smallSymbolFont.Dispose()
      } else {
        $g.DrawString($story.Body,$bodyFont,$softBrush,$bodyRect)
      }

      if ($story.Note) {
        $g.FillRectangle($mutedBrush,105,1405,870,120)
        $noteFont = Fit-Font $g $story.Note 'Arial' 34 28 800 90 ([System.Drawing.FontStyle]::Regular)
        $g.DrawString($story.Note,$noteFont,$greenBrush,(New-Object System.Drawing.RectangleF 140,1430,800,85))
        $noteFont.Dispose()
      }

      $g.FillRectangle($amberBrush,105,1580,870,165)
      $ctaFont = Fit-Font $g $story.Cta 'Arial' 48 36 760 70 ([System.Drawing.FontStyle]::Bold)
      $ctaSize = $g.MeasureString($story.Cta,$ctaFont)
      $g.DrawString($story.Cta,$ctaFont,$greenBrush,540-($ctaSize.Width/2),1610)
      $urlFont = [System.Drawing.Font]::new('Arial',38,[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
      $urlSize = $g.MeasureString($story.Url,$urlFont)
      $g.DrawString($story.Url,$urlFont,$greenBrush,540-($urlSize.Width/2),1680)

      $footerFont = [System.Drawing.Font]::new('Arial',28,[System.Drawing.FontStyle]::Regular,[System.Drawing.GraphicsUnit]::Pixel)
      $g.DrawString('İzmir • 25 Ağustos kontrollü açılış',$footerFont,$softBrush,105,1805)

      $path = Join-Path $output ($story.File + '-1080x1920.png')
      $bmp.Save($path,[System.Drawing.Imaging.ImageFormat]::Png)

      $eyebrowFont.Dispose(); $titleFont.Dispose(); $bodyFont.Dispose(); $ctaFont.Dispose(); $urlFont.Dispose(); $footerFont.Dispose()
      $greenBrush.Dispose(); $softBrush.Dispose(); $amberBrush.Dispose(); $creamBrush.Dispose(); $mutedBrush.Dispose(); $border.Dispose(); $accentPen.Dispose()
    } finally { $g.Dispose(); $bmp.Dispose() }
  }
} finally { $logo.Dispose() }

Get-ChildItem -LiteralPath $output -Filter '*.png' | Sort-Object Name | Select-Object FullName,Length
