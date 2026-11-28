# MUC: start the packaged app and check that it is locked down. Used by CI; can also be run
# locally after package.ps1:
#   .\scripts\muc\runtime-test.ps1 -AppExe "build\muc\MUC PDF\MUC PDF.exe"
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

    $out = "$logDir\rotated.pdf"
    $code = & curl.exe -s -o $out -w "%{http_code}" -F "fileInput=@$SamplePdf;type=application/pdf" -F "angle=90" "$base/api/v1/general/rotate-pdf"
    $isPdf = (Test-Path $out) -and ([System.Text.Encoding]::ASCII.GetString([System.IO.File]::ReadAllBytes($out)[0..3]) -eq '%PDF')
    Test-Check 'real PDF operation works without login (rotate)' (([int]$code -eq 200) -and $isPdf) "HTTP $code"

    # branding: page title and the Producer written into output PDFs
    Test-Check 'page title is MUC PDF' ($html -match '<title>MUC PDF</title>') 'index.html <title>'
    # the info dictionary sits in a compressed object stream, so read it back through the app itself
    $infoJson = (& curl.exe -s -F "fileInput=@$out;type=application/pdf" "$base/api/v1/security/get-info-on-pdf") -join ''
    Set-Content -Path "$logDir\rotated-info.json" -Value $infoJson
    $producer = if ($infoJson -match '"Producer"\s*:\s*"([^"]*)"') { $Matches[1] } else { '' }
    $creator = if ($infoJson -match '"Creator"\s*:\s*"([^"]*)"') { $Matches[1] } else { '' }
    Test-Check 'output PDF metadata says MUC PDF' (($producer -match 'MUC PDF') -and ("$producer $creator" -notmatch 'Stirling')) "Producer: $producer; Creator: $creator"

    # tools removed in code must be refused even though they exist in upstream
    Test-Check 'removed tool refused (timestamp, contacts a TSA)' ((Get-Status @('-F', "fileInput=@$SamplePdf", "$base/api/v1/security/timestamp-pdf")) -eq 403) 'expected 403'
    Test-Check 'removed tool refused (OCR)' ((Get-Status @('-F', "fileInput=@$SamplePdf", "$base/api/v1/misc/ocr-pdf")) -eq 403) 'expected 403'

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
    Test-Check 'UI is branded MUC PDF' ((-not $ui.fatal) -and ($ui.stirlingMentions -eq 0) -and ($ui.title -match 'MUC PDF')) "title: $($ui.title); other Stirling mentions: $($ui.stirlingMentions)"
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

    $settings = Join-Path $env:LOCALAPPDATA 'MUC-PDF\configs\settings.yml'
    Test-Check 'settings stored in the user profile' (Test-Path $settings) $settings
    if (Test-Path $settings) {
        Test-Check 'login disabled in settings' ([bool](Select-String -Path $settings -Pattern '^\s*enableLogin: false' -Quiet)) 'enableLogin: false'
        Copy-Item $settings "$logDir\settings.yml"
    }
    $appLog = Join-Path $env:LOCALAPPDATA 'MUC-PDF\logs\info.log'
    if (Test-Path $appLog) { Copy-Item $appLog "$logDir\info.log" }
} finally {
    Get-Process -Id $pids -ErrorAction SilentlyContinue | Stop-Process -Force
}

if ($failures.Count) { throw "RESULT: FAIL ($($failures -join '; '))" }
Write-Host "RESULT: PASS"
