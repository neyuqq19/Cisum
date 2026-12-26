# Script tạo shortcut Cisum trên Desktop và thư mục dự án
$ErrorActionPreference = "Stop"

$workspace = Split-Path -Parent $PSScriptRoot
$electronExe = Join-Path $workspace "node_modules\electron\dist\electron.exe"
$iconPath = Join-Path $workspace "public\icons\app.ico"
$pngPath = Join-Path $workspace "public\icons\icon-512.png"

# Đảm bảo file app.ico tồn tại, nếu chưa có thì tạo từ PNG
if (-not (Test-Path $iconPath) -and (Test-Path $pngPath)) {
    Write-Host "Dang tao app.ico tu icon-512.png..."
    Add-Type -AssemblyName System.Drawing
    $bmp = [System.Drawing.Bitmap]::FromFile($pngPath)
    $thumb = New-Object System.Drawing.Bitmap 256, 256
    $g = [System.Drawing.Graphics]::FromImage($thumb)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.DrawImage($bmp, 0, 0, 256, 256)
    $hIcon = $thumb.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($hIcon)
    $fs = New-Object System.IO.FileStream $iconPath, ([System.IO.FileMode]::Create)
    $icon.Save($fs)
    $fs.Close()
    $icon.Dispose()
    $g.Dispose()
    $thumb.Dispose()
    $bmp.Dispose()
}

$WshShell = New-Object -ComObject WScript.Shell
$desc = "Cisum - Trình phát nhạc Apple Music Liquid Glass"

# 1. Shortcut tren Desktop
$desktopDir = [Environment]::GetFolderPath('Desktop')
$desktopLnk = Join-Path $desktopDir "Cisum.lnk"
$sc1 = $WshShell.CreateShortcut($desktopLnk)
$sc1.TargetPath = $electronExe
$sc1.Arguments = "."
$sc1.WorkingDirectory = $workspace
if (Test-Path $iconPath) {
    $sc1.IconLocation = "$iconPath,0"
}
$sc1.Description = $desc
$sc1.Save()
Write-Host "Da tao shortcut tai Desktop: $desktopLnk"

# 2. Shortcut trong thu muc Cisum
$projLnk = Join-Path $workspace "Cisum.lnk"
$sc2 = $WshShell.CreateShortcut($projLnk)
$sc2.TargetPath = $electronExe
$sc2.Arguments = "."
$sc2.WorkingDirectory = $workspace
if (Test-Path $iconPath) {
    $sc2.IconLocation = "$iconPath,0"
}
$sc2.Description = $desc
$sc2.Save()
Write-Host "Da tao shortcut tai thu muc du an: $projLnk"

# 3. Kiem tra thu muc Desktop chuan (neu co)
$altDesktop = [System.IO.Path]::Combine($env:USERPROFILE, "Desktop")
if ((Test-Path $altDesktop) -and ($altDesktop -ne $desktopDir)) {
    $altLnk = Join-Path $altDesktop "Cisum.lnk"
    $sc3 = $WshShell.CreateShortcut($altLnk)
    $sc3.TargetPath = $electronExe
    $sc3.Arguments = "."
    $sc3.WorkingDirectory = $workspace
    if (Test-Path $iconPath) {
        $sc3.IconLocation = "$iconPath,0"
    }
    $sc3.Description = $desc
    $sc3.Save()
    Write-Host "Da tao shortcut tai $altLnk"
}

Write-Host "Hoan tat tao shortcut Cisum!"
