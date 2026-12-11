# 一键构建 PaperSplit fpk（飞牛 fnOS）
# 用法：在仓库根目录执行  powershell -File fnos-fpk\build.ps1

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot          # 仓库根目录（前端源码也在根目录）
$pkg = Join-Path $PSScriptRoot 'PaperSplit'       # fpk 打包工程

# fnpack：优先用仓库内 tools\fnpack.exe，其次用 PATH 里的 fnpack
$fnpack = $null
$localFnpack = Join-Path $root 'tools\fnpack.exe'
if (Test-Path $localFnpack) {
    $fnpack = $localFnpack
} else {
    $cmd = Get-Command fnpack -ErrorAction SilentlyContinue
    if ($cmd) { $fnpack = $cmd.Source }
}
if (-not $fnpack) {
    throw "缺少打包工具 fnpack：可下载 fnpack-*-windows-amd64 放入 tools\fnpack.exe，或加入 PATH。下载：https://developer.fnnas.com/docs/cli/fnpack"
}

Write-Host '[1/3] 构建前端 ...' -ForegroundColor Cyan
Push-Location $root
try {
    if (-not (Test-Path (Join-Path $root 'node_modules'))) { npm install }
    npm run build
} finally {
    Pop-Location
}

Write-Host '[2/3] 同步产物到打包工程 ...' -ForegroundColor Cyan
$site = Join-Path $pkg 'app\site'
if (Test-Path $site) { Remove-Item -Recurse -Force $site }
New-Item -ItemType Directory -Force -Path $site | Out-Null
Copy-Item -Recurse -Force (Join-Path $root 'dist\*') $site
Copy-Item -Force (Join-Path $root 'fnos\server.cjs') (Join-Path $pkg 'app\server.cjs')

# 顺带把站点图标压小，避免 favicon 占几百 KB
Add-Type -AssemblyName System.Drawing
$logoPath = Join-Path $root 'public\favicon.png'
$logo = [System.Drawing.Image]::FromFile($logoPath)
$bmp = New-Object System.Drawing.Bitmap(128, 128)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.DrawImage($logo, 0, 0, 128, 128)
$g.Dispose()
$bmp.Save((Join-Path $site 'favicon.png'), [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
$logo.Dispose()

Write-Host '[3/3] 打包 fpk ...' -ForegroundColor Cyan
Push-Location $root
try {
    & $fnpack build --directory $pkg --nosign
} finally {
    Pop-Location
}

Write-Host "完成：$(Join-Path $root 'PaperSplit.fpk')" -ForegroundColor Green
