# Arkivon: upload the release files of build\arkivon\ to the server's staging folder over SFTP.
# The "deploy" account on the server can only reach /releases (chrooted SFTP, no shell). Files go
# to /releases/<version>.partial first and the folder is renamed at the end, so the server never
# sees half an upload and an existing version is never overwritten. Publishing stays a separate,
# manual step on the server:  php artisan arkivon:release:publish <version>
#
# GitHub Actions: DEPLOY_KEY (private key) and KNOWN_HOSTS (the server's host key line) come from
# repository secrets. Local run:
#   .\scripts\arkivon\upload-release.ps1 -KeyFile "$env:USERPROFILE\.ssh\arkivon_deploy" -KnownHostsFile "$env:USERPROFILE\.ssh\arkivon_known_hosts"
param(
    [string]$KeyFile,
    [string]$KnownHostsFile,
    [string]$User = 'deploy',
    [int]$Port = 22
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$out = Join-Path $root 'build\arkivon'
. "$PSScriptRoot\server-ip.ps1"
$server = Get-ArkivonServerIp

$version = (Select-String -Path (Join-Path $out 'latest.yml') -Pattern '^version:\s*(\S+)').Matches[0].Groups[1].Value
if ($version -notmatch '^\d+\.\d+\.\d+-arkivon\.\d+$') { throw "Unexpected version in latest.yml: $version" }
$files = @(
    "Arkivon-PDF-Editor-Setup-$version.exe",
    "Arkivon-PDF-Editor-Setup-$version.exe.blockmap",
    'latest.yml',
    'SHA256SUMS.txt'
) | ForEach-Object { Join-Path $out $_ }
foreach ($f in $files) { if (-not (Test-Path $f)) { throw "Release file missing: $f" } }
# every file listed in SHA256SUMS.txt (installer and blockmap) must match before anything is sent
$sums = Get-Content (Join-Path $out 'SHA256SUMS.txt') | Where-Object { $_ -match '^([0-9a-f]{64})\s+(\S+)$' } |
    ForEach-Object { [pscustomobject]@{ Hash = $Matches[1]; Name = $Matches[2] } }
foreach ($need in $files[0..1] | ForEach-Object { Split-Path $_ -Leaf }) {
    $entry = $sums | Where-Object Name -eq $need
    if (-not $entry) { throw "SHA256SUMS.txt has no line for $need" }
    if ((Get-FileHash (Join-Path $out $need) -Algorithm SHA256).Hash.ToLower() -ne $entry.Hash) { throw "SHA256SUMS.txt does not match $need" }
}

$temp = if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { [System.IO.Path]::GetTempPath() }
$cleanup = @()
try {
    if (-not $KeyFile) {
        if (-not $env:DEPLOY_KEY) { throw "No key: pass -KeyFile or set DEPLOY_KEY" }
        $KeyFile = Join-Path $temp 'arkivon_deploy'
        Set-Content -Path $KeyFile -Value ($env:DEPLOY_KEY.Trim() + "`n") -NoNewline -Encoding ascii
        # OpenSSH refuses a private key that other accounts can read
        & icacls $KeyFile /inheritance:r /grant:r "$($env:USERNAME):(R)" | Out-Null
        $cleanup += $KeyFile
    }
    if (-not $KnownHostsFile) {
        if (-not $env:KNOWN_HOSTS) { throw "No host key: pass -KnownHostsFile or set KNOWN_HOSTS" }
        $KnownHostsFile = Join-Path $temp 'arkivon_known_hosts'
        Set-Content -Path $KnownHostsFile -Value ($env:KNOWN_HOSTS.Trim() + "`n") -NoNewline -Encoding ascii
        $cleanup += $KnownHostsFile
    }

    $partial = "/releases/$version.partial"
    $batch = @("-mkdir $partial") + ($files | ForEach-Object { "put `"$_`" $partial/" }) + @("rename $partial /releases/$version")
    $batchFile = Join-Path $temp 'arkivon_sftp_batch.txt'
    Set-Content -Path $batchFile -Value ($batch -join "`n") -Encoding ascii
    $cleanup += $batchFile

    Write-Host "Uploading $version to $User@${server}:/releases/$version ..."
    & sftp -b $batchFile -i $KeyFile -P $Port `
        -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$KnownHostsFile" `
        "$User@$server"
    if ($LASTEXITCODE -ne 0) { throw "SFTP upload failed (exit $LASTEXITCODE). If /releases/$version already exists, use a new release number." }
    Write-Host "Uploaded. Publish it on the server with:  php artisan arkivon:release:publish $version"
} finally {
    foreach ($f in $cleanup) { Remove-Item $f -Force -ErrorAction SilentlyContinue }
}
