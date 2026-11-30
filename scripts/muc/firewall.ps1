# MUC: block all network traffic of "MUC PDF Editor.exe", its PDF engine and OCR engine (as Administrator).
# The installer already adds these rules (desktop/build-res/installer.nsh); this script re-adds them.
# The window talks to the engine over 127.0.0.1, and Windows Firewall does not filter loopback,
# so the app keeps working while every connection to another machine is blocked.
#
# Usage:  .\firewall.ps1 -AppExe "C:\Program Files\MUC PDF Editor\MUC PDF Editor.exe"
param(
    [Parameter(Mandatory = $true)][string]$AppExe
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $AppExe)) { throw "Not found: $AppExe" }
$AppExe = (Resolve-Path $AppExe).Path

# the PDF engine and the OCR engine run as their own processes, so they get the same rules
$programs = @{ 'MUC PDF Editor' = $AppExe }
$engineDir = Join-Path (Split-Path $AppExe) 'resources\engine'
if (Test-Path "$engineDir\MUC PDF Engine.exe") { $programs['MUC PDF Engine'] = "$engineDir\MUC PDF Engine.exe" }
if (Test-Path "$engineDir\tesseract\tesseract.exe") { $programs['MUC PDF OCR'] = "$engineDir\tesseract\tesseract.exe" }

foreach ($label in $programs.Keys) {
    foreach ($dir in 'Outbound', 'Inbound') {
        $name = "$label - block $dir"
        Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
        New-NetFirewallRule -DisplayName $name -Direction $dir -Program $programs[$label] -Action Block -Profile Any | Out-Null
        Write-Host "Rule added: $name ($($programs[$label]))"
    }
}
