# MUC: block all network traffic of "MUC PDF.exe" (run once per laptop, as Administrator).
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

foreach ($dir in 'Outbound', 'Inbound') {
    $name = "MUC PDF - block $dir"
    Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $name -Direction $dir -Program $AppExe -Action Block -Profile Any | Out-Null
    Write-Host "Rule added: $name ($AppExe)"
}
