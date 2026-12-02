# Arkivon: the licence and update server address from desktop/license-config.json, and the IPv4
# ranges around it that the firewall blocks for the app window. Dot-sourced by firewall.ps1 and
# package.ps1.

function Get-ArkivonServerIp {
    $config = Get-Content (Join-Path $PSScriptRoot '..\..\desktop\license-config.json') -Raw | ConvertFrom-Json
    $hostName = ([Uri]$config.serverUrl).Host
    $ip = $null
    if (-not [System.Net.IPAddress]::TryParse($hostName, [ref]$ip) -or $ip.AddressFamily -ne 'InterNetwork') {
        # shortcut: a domain name has no fixed address to allow; switch the rules to it when one is bought
        throw "serverUrl must be an IPv4 address for the firewall rules: $($config.serverUrl)"
    }
    return $ip
}

function Get-ArkivonOtherIpv4([System.Net.IPAddress]$ip) {
    $bytes = $ip.GetAddressBytes(); [Array]::Reverse($bytes)
    $n = [BitConverter]::ToUInt32($bytes, 0)
    $toIp = { param([uint32]$v) $b = [BitConverter]::GetBytes($v); [Array]::Reverse($b); ([System.Net.IPAddress]::new($b)).ToString() }
    $ranges = @()
    if ($n -gt 0) { $ranges += "0.0.0.0-$(& $toIp ($n - 1))" }
    if ($n -lt [uint32]::MaxValue) { $ranges += "$(& $toIp ($n + 1))-255.255.255.255" }
    return $ranges
}
