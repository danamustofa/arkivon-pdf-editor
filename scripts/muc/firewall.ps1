# MUC: block all network traffic of "MUC PDF.exe" and its OCR engine (run once per laptop, as Administrator).
# The app talks to the browser over 127.0.0.1, and Windows Firewall does not filter loopback,
# so the app keeps working while every connection to another machine is blocked.
#
# Usage:  .\firewall.ps1 -AppExe "C:\Program Files\MUC PDF\MUC PDF.exe"
param(
    [Parameter(Mandatory = $true)][string]$AppExe
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $AppExe)) { throw "Not found: $AppExe" }
$AppExe = (Resolve-Path $AppExe).Path

# the bundled OCR engine runs as its own process, so it gets the same rules
$programs = @{ 'MUC PDF' = $AppExe }
$tesseract = Join-Path (Split-Path $AppExe) 'tesseract\tesseract.exe'
if (Test-Path $tesseract) { $programs['MUC PDF OCR'] = $tesseract }

foreach ($label in $programs.Keys) {
    foreach ($dir in 'Outbound', 'Inbound') {
        $name = "$label - block $dir"
        Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
        New-NetFirewallRule -DisplayName $name -Direction $dir -Program $programs[$label] -Action Block -Profile Any | Out-Null
        Write-Host "Rule added: $name ($($programs[$label]))"
    }
}
