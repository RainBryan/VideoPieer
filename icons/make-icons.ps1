# Renders the VideoPieer icon at 16, 32, 48 and 128 px.
# Run: powershell -ExecutionPolicy Bypass -File icons\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$dir = $PSScriptRoot

function RoundRect([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = 2 * $r
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

foreach ($size in 16, 32, 48, 128) {
  $S = 512  # draw big, then scale down for smooth edges
  $big = New-Object System.Drawing.Bitmap $S, $S
  $g = [System.Drawing.Graphics]::FromImage($big)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)

  # Background: blue-to-pink rounded square
  $bg = RoundRect 16 16 480 480 110
  $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush (New-Object System.Drawing.Point 0, 0), (New-Object System.Drawing.Point 512, 512), ([System.Drawing.Color]::FromArgb(255, 74, 124, 255)), ([System.Drawing.Color]::FromArgb(255, 255, 90, 168))
  $g.FillPath($grad, $bg)

  # Big screen outline (thicker at small sizes so it stays visible)
  $stroke = if ($size -le 16) { 52 } elseif ($size -le 32) { 42 } else { 34 }
  $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), $stroke
  $pen.LineJoin = 'Round'
  # Classic picture-in-picture symbol: screen outline with a small filled window
  # tucked inside its bottom-right corner.
  $screen = RoundRect 84 128 344 256 30
  $g.DrawPath($pen, $screen)

  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $mini = RoundRect 236 244 140 92 16
  $g.FillPath($white, $mini)

  $out = New-Object System.Drawing.Bitmap $size, $size
  $g2 = [System.Drawing.Graphics]::FromImage($out)
  $g2.InterpolationMode = 'HighQualityBicubic'
  $g2.PixelOffsetMode = 'HighQuality'
  $g2.DrawImage($big, 0, 0, $size, $size)
  $out.Save((Join-Path $dir "$size.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $g2.Dispose(); $out.Dispose(); $g.Dispose(); $big.Dispose()
}
"done"
