# Arkivon: re-add the Windows Firewall rules of the installer (desktop/build-res/installer.nsh), as
# Administrator. The PDF engine and OCR engine may not reach any other machine; the app window may
# reach only the licence and update server from desktop/license-config.json. The window talks to
# the engine over 127.0.0.1, which Windows Firewall does not filter.
#
# Usage:  .\firewall.ps1 -AppExe "C:\Program Files\Arkivon PDF Editor\Arkivon PDF Editor.exe"
param(
    [Parameter(Mandatory = $true)][string]$AppExe
)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path $AppExe)) { throw "Not found: $AppExe" }
$AppExe = (Resolve-Path $AppExe).Path
. "$PSScriptRoot\server-ip.ps1"
$server = Get-ArkivonServerIp

function Set-BlockRule($name, $dir, $program, $remote) {
    Get-NetFirewallRule -DisplayName $name -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $name -Direction $dir -Program $program -Action Block -Profile Any -RemoteAddress $remote | Out-Null
    Write-Host "Rule added: $name ($program, blocked: $($remote -join ', '))"
}

Set-BlockRule 'Arkivon PDF Editor - block outbound' Outbound $AppExe (Get-ArkivonOtherIpv4 $server)
Set-BlockRule 'Arkivon PDF Editor - block outbound IPv6' Outbound $AppExe @('::/1', '8000::/1')
Set-BlockRule 'Arkivon PDF Editor - block inbound' Inbound $AppExe 'Any'

# the PDF engine and the OCR engine run as their own processes and stay fully offline
$engineDir = Join-Path (Split-Path $AppExe) 'resources\engine'
$offline = @{ 'Arkivon Engine' = "$engineDir\Arkivon Engine.exe"; 'Arkivon OCR' = "$engineDir\tesseract\tesseract.exe" }
foreach ($label in $offline.Keys) {
    if (-not (Test-Path $offline[$label])) { continue }
    foreach ($dir in 'Outbound', 'Inbound') {
        Set-BlockRule "$label - block $dir" $dir $offline[$label] 'Any'
    }
}
