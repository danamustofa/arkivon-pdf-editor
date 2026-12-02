# MUC: get the Tesseract OCR engine that ships with Arkivon PDF Editor, into build\tesseract\.
# Used by package.ps1 (copied next to "Arkivon Engine.exe") and dev.ps1 (ARKIVON_TESSERACT_DIR).
#
# - Tesseract 5.4.0 for Windows x64, UB Mannheim build (official GitHub release), Apache-2.0
# - language data eng + ind from tesseract-ocr/tessdata at a fixed commit, Apache-2.0
# Every download is checked against a pinned SHA-256. The installer is only unpacked with 7-Zip,
# never run. Only tesseract.exe, the 26 DLLs it loads and the data it needs are kept (the
# training tools, ICU, Cairo, GLib and Java viewer are left out).
# Downloads happen at build time only; the app never downloads anything.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$out = "$root\build\tesseract"
$cache = "$root\build\tesseract-download"

$installer = @{
    Url    = 'https://github.com/UB-Mannheim/tesseract/releases/download/v5.4.0.20240606/tesseract-ocr-w64-setup-5.4.0.20240606.exe'
    Sha256 = 'c885fff6998e0608ba4bb8ab51436e1c6775c2bafc2559a19b423e18678b60c9'
}
$tessdataCommit = 'ced78752cc61322fb554c280d13360b35b8684e4'
$languages = @{
    eng = 'daa0c97d651c19fba3b25e81317cd697e9908c8208090c94c3905381c23fc047'
    ind = '45adaade8715f553c108334f603f24e4bc902fc6763892b5a9245afe230c82b4'
}
# import closure of tesseract.exe 5.4.0 (DLLs it actually loads)
$dlls = @(
    'libLerc.dll', 'libarchive-13.dll', 'libb2-1.dll', 'libbz2-1.dll', 'libcrypto-3-x64.dll',
    'libdeflate.dll', 'libexpat-1.dll', 'libgcc_s_seh-1.dll', 'libgif-7.dll', 'libiconv-2.dll',
    'libjbig-0.dll', 'libjpeg-8.dll', 'libleptonica-6.dll', 'liblz4.dll', 'liblzma-5.dll',
    'libopenjp2-7.dll', 'libpng16-16.dll', 'libsharpyuv-0.dll', 'libstdc++-6.dll',
    'libtesseract-5.dll', 'libtiff-6.dll', 'libwebp-7.dll', 'libwebpmux-3.dll',
    'libwinpthread-1.dll', 'libzstd.dll', 'zlib1.dll'
)
$stamp = "5.4.0.20240606+$tessdataCommit+$(($languages.Keys | Sort-Object) -join ',')"

if ((Test-Path "$out\tesseract.exe") -and (Test-Path "$out\.version") -and ((Get-Content "$out\.version" -Raw).Trim() -eq $stamp)) {
    Write-Host "Tesseract already prepared in $out"
    return
}

function Get-Verified([string]$Url, [string]$Sha256, [string]$Path) {
    if (-not ((Test-Path $Path) -and ((Get-FileHash $Path -Algorithm SHA256).Hash -eq $Sha256))) {
        Write-Host "Downloading $Url"
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri $Url -OutFile $Path -UseBasicParsing
    }
    $actual = (Get-FileHash $Path -Algorithm SHA256).Hash
    if ($actual -ne $Sha256) {
        Remove-Item $Path -Force
        throw "SHA-256 mismatch for $Url (got $actual)"
    }
}

New-Item -ItemType Directory -Force $cache | Out-Null
$setup = "$cache\tesseract-setup.exe"
Get-Verified $installer.Url $installer.Sha256 $setup
foreach ($lang in $languages.Keys) {
    Get-Verified "https://raw.githubusercontent.com/tesseract-ocr/tessdata/$tessdataCommit/$lang.traineddata" $languages[$lang] "$cache\$lang.traineddata"
}

$sevenZip = @("$env:ProgramFiles\7-Zip\7z.exe", "${env:ProgramFiles(x86)}\7-Zip\7z.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $sevenZip) { throw "7-Zip is needed to unpack the Tesseract installer (https://www.7-zip.org)" }
$unpacked = "$cache\unpacked"
if (Test-Path $unpacked) { Remove-Item -Recurse -Force $unpacked }
& $sevenZip x -y "-o$unpacked" $setup | Out-Null
if ($LASTEXITCODE -ne 0) { throw "7-Zip could not unpack $setup" }

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\tessdata\configs", "$out\licenses" | Out-Null
Copy-Item "$unpacked\tesseract.exe" $out
foreach ($d in $dlls) { Copy-Item "$unpacked\$d" $out }
Copy-Item "$unpacked\tessdata\pdf.ttf" "$out\tessdata\"       # font of the invisible text layer
Copy-Item "$unpacked\tessdata\configs\*" "$out\tessdata\configs\"
foreach ($lang in $languages.Keys) { Copy-Item "$cache\$lang.traineddata" "$out\tessdata\" }
Copy-Item "$unpacked\doc\LICENSE", "$unpacked\doc\AUTHORS", "$unpacked\doc\README.md" "$out\licenses\"
Set-Content -Path "$out\.version" -Value $stamp -Encoding ascii
"{0:N0} MB in $out" -f ((Get-ChildItem $out -Recurse | Measure-Object Length -Sum).Sum / 1MB) | Write-Host
