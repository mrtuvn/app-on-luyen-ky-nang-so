# Biên dịch Tailwind: css/input.css -> css/app.css (không cần Node).
#   powershell -File tools/tailwind.ps1          # build một lần, có nén
#   powershell -File tools/tailwind.ps1 -Watch   # theo dõi khi phát triển
param([switch]$Watch)

$ErrorActionPreference = 'Stop'
$Version = 'v4.1.11'
$Root = Split-Path -Parent $PSScriptRoot
$Bin = Join-Path $PSScriptRoot 'bin\tailwindcss.exe'

if (-not (Test-Path $Bin)) {
    New-Item -ItemType Directory -Force (Split-Path $Bin) | Out-Null
    $Url = "https://github.com/tailwindlabs/tailwindcss/releases/download/$Version/tailwindcss-windows-x64.exe"
    Write-Host "Tải Tailwind CLI $Version ..."
    Invoke-WebRequest -Uri $Url -OutFile $Bin
}

Push-Location $Root
try {
    if ($Watch) { & $Bin -i css/input.css -o css/app.css --watch }
    else { & $Bin -i css/input.css -o css/app.css --minify }
} finally {
    Pop-Location
}
