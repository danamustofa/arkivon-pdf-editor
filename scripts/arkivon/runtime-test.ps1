# MUC: start the packaged app and check that it is locked down. Used by CI; can also be run
# locally after package.ps1:
#   .\scripts\arkivon\runtime-test.ps1 -AppExe "build\arkivon\Arkivon Engine\Arkivon Engine.exe"
param(
    [Parameter(Mandatory = $true)][string]$AppExe,
    [int]$Port = 8766,
    [int]$StartupSeconds = 180,
    [int]$WatchSeconds = 60
)
$ErrorActionPreference = 'Stop'
$AppExe = (Resolve-Path $AppExe).Path
$logDir = Join-Path (Split-Path (Split-Path $AppExe)) 'runtime-test'
New-Item -ItemType Directory -Force $logDir | Out-Null
Remove-Item (Join-Path $logDir 'results.txt') -ErrorAction SilentlyContinue
$base = "http://127.0.0.1:$Port"

# A minimal one-page PDF with a correct xref table, so the test does not depend on sample files
$objects = @(
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>'
)
$pdf = "%PDF-1.4`n"
$offsets = @()
for ($i = 0; $i -lt $objects.Count; $i++) {
    $offsets += $pdf.Length
    $pdf += "$($i + 1) 0 obj`n$($objects[$i])`nendobj`n"
}
$xref = $pdf.Length
$pdf += "xref`n0 $($objects.Count + 1)`n0000000000 65535 f `n"
foreach ($o in $offsets) { $pdf += ("{0:D10} 00000 n `n" -f $o) }
$pdf += "trailer`n<< /Size $($objects.Count + 1) /Root 1 0 R >>`nstartxref`n$xref`n%%EOF`n"
$SamplePdf = Join-Path $logDir 'sample.pdf'
[System.IO.File]::WriteAllText($SamplePdf, $pdf, [System.Text.Encoding]::ASCII)
$failures = @()
function Test-Check($name, [bool]$ok, $detail) {
    $line = "{0}  {1}  {2}" -f ($(if ($ok) { 'PASS' } else { 'FAIL' })), $name, $detail
    Write-Host $line
    Add-Content "$logDir\results.txt" $line
    if (-not $ok) { $script:failures += $name }
}
# curl.exe ships with Windows 10/11; it lets us send forged Host/Origin headers
function Get-Status([string[]]$curlArgs) {
    $code = & curl.exe -s -o NUL -w "%{http_code}" @curlArgs
    return [int]$code
}

$proc = Start-Process -FilePath $AppExe -PassThru
$pids = @($proc.Id)
try {
    $ready = $false
    for ($i = 0; $i -lt $StartupSeconds; $i += 3) {
        Start-Sleep -Seconds 3
        if ((Get-Status @("$base/api/v1/info/status")) -eq 200) { $ready = $true; break }
    }
    Test-Check 'app starts and answers on 127.0.0.1' $ready "$base after up to $StartupSeconds s"
    if (-not $ready) { throw "app did not start" }

    # the JVM runs inside the launcher process, so its PID owns the sockets
    $pids += @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$($proc.Id)" | ForEach-Object ProcessId)

    $html = (& curl.exe -s "$base/") -join "`n"
    Test-Check 'frontend served with strict CSP' ($html -match "connect-src 'self'") 'index.html'


    # Arkivon: without a licence the packaged engine is read-only, so every tool is refused
    Test-Check 'tools locked without a licence (read-only mode)' ((Get-Status @('-F', "fileInput=@$SamplePdf;type=application/pdf", '-F', 'angle=90', "$base/api/v1/general/rotate-pdf")) -eq 403) 'expected 403'
    # The tool checks need this computer's own licence token, saved by the app after activation.
    # The installed engine never trusts a test key, so without a token they are skipped.
    $licFile = Join-Path $env:APPDATA 'Arkivon PDF Editor\license.json'
    $licensed = $false
    if (Test-Path $licFile) {
        $bodyFile = "$logDir\license-body.json"
        @{ token = (Get-Content $licFile -Raw | ConvertFrom-Json).token } | ConvertTo-Json -Compress | Set-Content -Path $bodyFile -NoNewline -Encoding ascii
        $licStatus = (& curl.exe -s -H 'Content-Type: application/json' --data-binary "@$bodyFile" "$base/api/v1/arkivon/license") -join ''
        Remove-Item $bodyFile
        $licensed = $licStatus -match '"toolsAllowed":true'
    }
    if (-not $licensed) {
        $line = "SKIP  tool checks (rotate, metadata, OCR, Mask Data, compress): no active licence in $licFile. Activate in the app, then run again."
        Write-Host $line
        Add-Content "$logDir\results.txt" $line
    }

    if ($licensed) {
        $out = "$logDir\rotated.pdf"
        $code = & curl.exe -s -o $out -w "%{http_code}" -F "fileInput=@$SamplePdf;type=application/pdf" -F "angle=90" "$base/api/v1/general/rotate-pdf"
        $isPdf = (Test-Path $out) -and ([System.Text.Encoding]::ASCII.GetString([System.IO.File]::ReadAllBytes($out)[0..3]) -eq '%PDF')
        Test-Check 'real PDF operation works without login (rotate)' (([int]$code -eq 200) -and $isPdf) "HTTP $code"

        # branding: page title and the Producer written into output PDFs
        Test-Check 'page title is Arkivon PDF Editor' ($html -match '<title>Arkivon PDF Editor</title>') 'index.html <title>'
        # the info dictionary sits in a compressed object stream, so read it back through the app itself
        $infoJson = (& curl.exe -s -F "fileInput=@$out;type=application/pdf" "$base/api/v1/security/get-info-on-pdf") -join ''
        Set-Content -Path "$logDir\rotated-info.json" -Value $infoJson
        $producer = if ($infoJson -match '"Producer"\s*:\s*"([^"]*)"') { $Matches[1] } else { '' }
        $creator = if ($infoJson -match '"Creator"\s*:\s*"([^"]*)"') { $Matches[1] } else { '' }
        Test-Check 'output PDF metadata says Arkivon PDF Editor' (($producer -match 'Arkivon PDF Editor') -and ("$producer $creator" -notmatch 'Stirling')) "Producer: $producer; Creator: $creator"

        # tools removed in code must be refused even though they exist in upstream
        Test-Check 'removed tool refused (timestamp, contacts a TSA)' ((Get-Status @('-F', "fileInput=@$SamplePdf", "$base/api/v1/security/timestamp-pdf")) -eq 403) 'expected 403'
        Test-Check 'removed tool refused (PDF to Word)' ((Get-Status @('-F', "fileInput=@$SamplePdf", '-F', 'outputFormat=docx', "$base/api/v1/convert/pdf/word")) -eq 403) 'expected 403'

        # OCR with the bundled Tesseract: an image of Indonesian text, made into a "scanned" PDF by the
        # app itself, must come back with searchable text
        Add-Type -AssemblyName System.Drawing
        $scanPng = Join-Path $logDir 'scan.png'
        $bmp = New-Object System.Drawing.Bitmap 1700, 420
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.Clear([System.Drawing.Color]::White)
        $font = New-Object System.Drawing.Font('Arial', 48)
        $g.DrawString('Faktur Pajak Nomor 010.000-26.12345678', $font, [System.Drawing.Brushes]::Black, 40, 80)
        $g.DrawString('Jumlah Rp 1.250.000 dibayar lunas', $font, [System.Drawing.Brushes]::Black, 40, 230)
        $bmp.Save($scanPng, [System.Drawing.Imaging.ImageFormat]::Png)
        $g.Dispose(); $bmp.Dispose()
        $scanPdf = Join-Path $logDir 'scan.pdf'
        $c1 = & curl.exe -s -o $scanPdf -w "%{http_code}" -F "fileInput=@$scanPng;type=image/png" -F 'fitOption=fitDocumentToImage' -F 'colorType=color' -F 'autoRotate=false' "$base/api/v1/convert/img/pdf"
        $ocrPdf = Join-Path $logDir 'scan-ocr.pdf'
        $c2 = & curl.exe -s -o $ocrPdf -w "%{http_code}" -F "fileInput=@$scanPdf;type=application/pdf" -F 'languages=ind' -F 'languages=eng' -F 'ocrType=skip-text' -F 'ocrRenderType=hocr' "$base/api/v1/misc/ocr-pdf"
        $ocrText = (& curl.exe -s -F "fileInput=@$ocrPdf;type=application/pdf" -F 'outputFormat=txt' "$base/api/v1/convert/pdf/text") -join ' '
        Set-Content -Path "$logDir\scan-ocr.txt" -Value $ocrText
        $ocrOk = ($ocrText -match 'Faktur') -and ($ocrText -match 'Pajak') -and ($ocrText -match 'dibayar')
        Test-Check 'OCR makes a scanned PDF searchable (bundled Tesseract, ind+eng)' (([int]$c1 -eq 200) -and ([int]$c2 -eq 200) -and $ocrOk) "img->pdf HTTP $c1, OCR HTTP $c2, text: $($ocrText.Substring(0, [Math]::Min(80, $ocrText.Length)))"
        Test-Check 'OCR engine is the bundled copy' (Test-Path (Join-Path (Split-Path $AppExe) 'tesseract\tesseract.exe')) (Join-Path (Split-Path $AppExe) 'tesseract')

        # Mask Data on the OCR result (the same chain as the "Mask Client Data (scans)" automation)
        $maskTypes = 'nik,npwp,nitku,fakturPajak,nopPbb,ntpn,kodeBilling,nib,rekening,email,phone'
        $scanJson = (& curl.exe -s -F "fileInput=@$ocrPdf;type=application/pdf" -F "dataTypes=$maskTypes" "$base/api/v1/security/mask-pdf/scan") -join ''
        Set-Content -Path "$logDir\mask-scan.json" -Value $scanJson
        $maskedPdf = Join-Path $logDir 'scan-masked.pdf'
        $c5 = & curl.exe -s -o $maskedPdf -w "%{http_code}" -F "fileInput=@$ocrPdf;type=application/pdf" -F "dataTypes=$maskTypes" -F 'maskStyle=box' -F 'convertPDFToImage=true' "$base/api/v1/security/mask-pdf"
        $maskedText = (& curl.exe -s -F "fileInput=@$maskedPdf;type=application/pdf" -F 'outputFormat=txt' "$base/api/v1/convert/pdf/text") -join ' '
        Test-Check 'Mask Data finds the tax invoice number in the OCR scan' ($scanJson -match '"type":"fakturPajak"') ($scanJson.Substring(0, [Math]::Min(120, $scanJson.Length)))
        Test-Check 'Mask Data removes it (text and image)' (([int]$c5 -eq 200) -and ($maskedText -notmatch '12345678')) "HTTP $c5, text after masking: $($maskedText.Trim().Substring(0, [Math]::Min(60, $maskedText.Trim().Length)))"

        # Compress (microPDF port): a photo-like scan stored losslessly must come back smaller, same pages.
        # Smooth colour noise stands in for a colour scan; plain black text on white is already small.
        $photoPng = Join-Path $logDir 'photo.png'
        $noise = New-Object System.Drawing.Bitmap 64, 64
        $rnd = New-Object System.Random 7
        for ($y = 0; $y -lt 64; $y++) { for ($x = 0; $x -lt 64; $x++) { $noise.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($rnd.Next(256), $rnd.Next(256), $rnd.Next(256))) } }
        $bmp = New-Object System.Drawing.Bitmap 1600, 1200
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.DrawImage($noise, 0, 0, 1600, 1200)
        $g.DrawString('Faktur Pajak', $font, [System.Drawing.Brushes]::Black, 40, 80)
        $bmp.Save($photoPng, [System.Drawing.Imaging.ImageFormat]::Png)
        $g.Dispose(); $bmp.Dispose(); $noise.Dispose()
        $photoPdf = Join-Path $logDir 'photo.pdf'
        & curl.exe -s -o $photoPdf -F "fileInput=@$photoPng;type=image/png" -F 'fitOption=fitDocumentToImage' -F 'colorType=color' -F 'autoRotate=false' "$base/api/v1/convert/img/pdf" | Out-Null
        $smallPdf = Join-Path $logDir 'photo-compressed.pdf'
        $c3 = & curl.exe -s -o $smallPdf -w "%{http_code}" -F "fileInput=@$photoPdf;type=application/pdf" -F 'optimizeLevel=5' "$base/api/v1/misc/compress-pdf"
        $smallInfo = (& curl.exe -s -F "fileInput=@$smallPdf;type=application/pdf" "$base/api/v1/security/get-info-on-pdf") -join ''
        $smallPages = if ($smallInfo -match '"Number of pages"\s*:\s*(\d+)') { [int]$Matches[1] } else { -1 }
        $inKB = if (Test-Path $photoPdf) { [int]((Get-Item $photoPdf).Length / 1KB) } else { 0 }
        $outKB = if (Test-Path $smallPdf) { [int]((Get-Item $smallPdf).Length / 1KB) } else { -1 }
        Test-Check 'compress makes the PDF smaller and keeps its pages' (([int]$c3 -eq 200) -and ($smallPages -eq 1) -and ($outKB -ge 0) -and ($outKB -lt $inKB)) "HTTP $c3, $inKB KB -> $outKB KB, pages: $smallPages"
    }

    Test-Check 'forged Host header rejected (DNS rebinding)' ((Get-Status @('-H', 'Host: attacker.example', "$base/api/v1/info/status")) -eq 403) 'expected 403'
    Test-Check 'foreign Origin rejected (cross-site request)' ((Get-Status @('-X', 'POST', '-H', 'Origin: https://evil.example', '-F', "fileInput=@$SamplePdf", "$base/api/v1/general/rotate-pdf")) -eq 403) 'expected 403'
    Test-Check 'cross-site fetch rejected' ((Get-Status @('-H', 'Sec-Fetch-Site: cross-site', "$base/api/v1/info/status")) -eq 403) 'expected 403'

    $listen = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $pids -contains $_.OwningProcess })
    $exposed = @($listen | Where-Object { $_.LocalAddress -notin @('127.0.0.1', '::1') })
    Test-Check 'listens on loopback only' (($listen.Count -gt 0) -and ($exposed.Count -eq 0)) (($listen | ForEach-Object { "$($_.LocalAddress):$($_.LocalPort)" }) -join ', ')

    # the UI in a real browser: it must render, accept a PDF, and never try to reach another host
    $saved = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $uiJson = (& node "$PSScriptRoot\ui-check.cjs" "$base/" $SamplePdf $logDir 2>&1 | Select-Object -Last 1) -join ''
    $ErrorActionPreference = $saved
    Set-Content -Path "$logDir\ui-check.json" -Value $uiJson
    $ui = $uiJson | ConvertFrom-Json
    $foreign = @($ui.hosts | Where-Object { $_ -notin @("127.0.0.1:$Port", 'blob', 'data') })
    Test-Check 'UI renders and accepts a PDF' ((-not $ui.fatal) -and $ui.uploaded -and ($ui.visibleText -gt 200)) "visible text: $($ui.visibleText) chars"
    Test-Check 'UI contacts no other host' ((-not $ui.fatal) -and ($foreign.Count -eq 0)) ($ui.hosts -join ', ')
    Test-Check 'UI has no CSP violations' ((-not $ui.fatal) -and (@($ui.cspViolations).Count -eq 0)) (@($ui.cspViolations) -join ' | ')
    Test-Check 'UI is branded Arkivon PDF Editor' ((-not $ui.fatal) -and ($ui.stirlingMentions -eq 0) -and ($ui.title -match 'Arkivon PDF Editor')) "title: $($ui.title); other Stirling mentions: $($ui.stirlingMentions)"
    Test-Check 'UI has no JavaScript errors' ((-not $ui.fatal) -and (@($ui.pageErrors).Count -eq 0)) ((@($ui.pageErrors) | ForEach-Object { $_.Split("`n")[0] }) -join ' | ')

    # watch for any connection to a non-loopback address while the app idles and works
    $seen = @{}
    for ($i = 0; $i -lt $WatchSeconds; $i += 2) {
        Get-NetTCPConnection -ErrorAction SilentlyContinue |
            Where-Object { ($pids -contains $_.OwningProcess) -and $_.State -ne 'Listen' -and $_.RemoteAddress -notin @('127.0.0.1', '::1', '0.0.0.0', '::') } |
            ForEach-Object { $seen["$($_.RemoteAddress):$($_.RemotePort)"] = $true }
        Start-Sleep -Seconds 2
    }
    Test-Check "no outbound connections in $WatchSeconds s" ($seen.Count -eq 0) (($seen.Keys) -join ', ')

    $settings = Join-Path $env:LOCALAPPDATA 'Arkivon\configs\settings.yml'
    Test-Check 'settings stored in the user profile' (Test-Path $settings) $settings
    if (Test-Path $settings) {
        Test-Check 'login disabled in settings' ([bool](Select-String -Path $settings -Pattern '^\s*enableLogin: false' -Quiet)) 'enableLogin: false'
        Copy-Item $settings "$logDir\settings.yml"
    }
    $appLog = Join-Path $env:LOCALAPPDATA 'Arkivon\logs\info.log'
    if (Test-Path $appLog) { Copy-Item $appLog "$logDir\info.log" }
} finally {
    Get-Process -Id $pids -ErrorAction SilentlyContinue | Stop-Process -Force
}

if ($failures.Count) { throw "RESULT: FAIL ($($failures -join '; '))" }
Write-Host "RESULT: PASS"
