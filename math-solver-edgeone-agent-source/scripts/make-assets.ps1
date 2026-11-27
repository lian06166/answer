Add-Type -AssemblyName System.Drawing
$assetDir = Join-Path $PSScriptRoot '..\assets'
New-Item -ItemType Directory -Path $assetDir -Force | Out-Null
for ($assetIndex = 0; $assetIndex -lt 3; $assetIndex++) {
    $bitmap = New-Object System.Drawing.Bitmap 640,280
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $backgrounds = @('#f1f7ff','#fff8ee','#eff8f5')
    $accents = @('#477fc4','#be914e','#4a9888')
    $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml($backgrounds[$assetIndex]))
    $gridPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(18,60,100,150)),1
    for ($gridX=0; $gridX -lt 640; $gridX+=24) { $graphics.DrawLine($gridPen,$gridX,0,$gridX,280) }
    for ($gridY=0; $gridY -lt 280; $gridY+=24) { $graphics.DrawLine($gridPen,0,$gridY,640,$gridY) }
    $color = [System.Drawing.ColorTranslator]::FromHtml($accents[$assetIndex])
    $pen = New-Object System.Drawing.Pen $color,3
    $brush = New-Object System.Drawing.SolidBrush $color
    $font = New-Object System.Drawing.Font 'Cambria',26
    $smallFont = New-Object System.Drawing.Font 'Consolas',12
    if ($assetIndex -eq 0) {
        $formulaText = 'f(x) = x' + [char]0x00B2 + ' - 2x + 3'
        $graphics.DrawString($formulaText,$font,$brush,45,103)
        $axis = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(80,60,100,150)),2
        $graphics.DrawLine($axis,434,220,594,220); $graphics.DrawLine($axis,449,239,449,37)
        $points = New-Object 'System.Collections.Generic.List[System.Drawing.PointF]'
        for ($curveX=446; $curveX -le 585; $curveX+=3) { $curveY=190-(($curveX-513)*($curveX-513)/37); $points.Add((New-Object System.Drawing.PointF $curveX,$curveY)) }
        $graphics.DrawLines($pen,$points.ToArray()); $graphics.FillEllipse($brush,509,186,8,8)
        $graphics.DrawString('(1,2)',$smallFont,$brush,512,198); $axis.Dispose()
    } elseif ($assetIndex -eq 1) {
        $formulaText = 'v = v' + [char]0x2080 + ' + at'
        $graphics.DrawString($formulaText,$font,$brush,54,103)
        $graphics.DrawLine($pen,373,204,582,204)
        $graphics.DrawRectangle($pen,400,136,87,42); $graphics.DrawLine($pen,416,136,430,113); $graphics.DrawLine($pen,430,113,467,113); $graphics.DrawLine($pen,467,113,481,136)
        $graphics.FillEllipse($brush,413,169,17,17); $graphics.FillEllipse($brush,462,169,17,17)
        $graphics.DrawLine($pen,513,142,589,142); $graphics.DrawLine($pen,589,142,578,134); $graphics.DrawLine($pen,589,142,578,150)
        $unitText = 'a = 2 m/s' + [char]0x00B2
        $graphics.DrawString($unitText,$smallFont,$brush,471,88)
    } else {
        $graphics.DrawString('n = m / M',$font,$brush,54,103)
        $liquidBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(45,$color))
        $liquidPoints = [System.Drawing.PointF[]]@((New-Object System.Drawing.PointF 425,162),(New-Object System.Drawing.PointF 555,162),(New-Object System.Drawing.PointF 578,211),(New-Object System.Drawing.PointF 405,211))
        $graphics.FillPolygon($liquidBrush,$liquidPoints)
        $flaskPoints = [System.Drawing.PointF[]]@((New-Object System.Drawing.PointF 466,61),(New-Object System.Drawing.PointF 466,120),(New-Object System.Drawing.PointF 405,211),(New-Object System.Drawing.PointF 578,211),(New-Object System.Drawing.PointF 517,120),(New-Object System.Drawing.PointF 517,61))
        $graphics.DrawLines($pen,$flaskPoints); $graphics.DrawLine($pen,457,61,526,61)
        $graphics.DrawString('NaCl',$smallFont,$brush,467,163); $graphics.DrawEllipse($pen,479,134,7,7); $graphics.DrawEllipse($pen,500,114,5,5)
        $liquidBrush.Dispose()
    }
    $bitmap.Save((Join-Path $assetDir "sample-$assetIndex.png"),[System.Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose(); $bitmap.Dispose(); $pen.Dispose(); $gridPen.Dispose(); $brush.Dispose(); $font.Dispose(); $smallFont.Dispose()
}
