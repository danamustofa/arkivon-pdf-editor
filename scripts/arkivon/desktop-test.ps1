# MUC: check the desktop app (Electron window + engine) as installed. Used by CI after
# runtime-test.ps1; can also be run locally after package.ps1:
#   .\scripts\arkivon\desktop-test.ps1 -DesktopExe "build\arkivon\desktop\win-unpacked\Arkivon PDF Editor.exe"
param(
    [Parameter(Mandatory = $true)][string]$DesktopExe,
    [int]$Port = 8766,
    [int]$StartupSeconds = 180,
    [int]$WatchSeconds = 30
)
$ErrorActionPreference = 'Stop'
$DesktopExe = (Resolve-Path $DesktopExe).Path
$logDir = Join-Path (Split-Path (Split-Path (Split-Path $DesktopExe))) 'desktop-test'
New-Item -ItemType Directory -Force $logDir | Out-Null
Remove-Item (Join-Path $logDir 'results.txt') -ErrorAction SilentlyContinue
$failures = @()
function Test-Check($name, [bool]$ok, $detail) {
    $line = "{0}  {1}  {2}" -f ($(if ($ok) { 'PASS' } else { 'FAIL' })), $name, $detail
    Write-Host $line
    Add-Content (Join-Path $logDir 'results.txt') $line
    if (-not $ok) { $script:failures += $name }
}
function Test-Engine { try { (Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$Port/api/v1/info/status" -TimeoutSec 3).StatusCode -eq 200 } catch { $false } }
function Get-Tree([int]$rootPid) {
    $all = @(Get-CimInstance Win32_Process)
    $ids = @($rootPid); $added = $true
    while ($added) {
        $added = $false
        foreach ($p in $all) { if (($ids -contains [int]$p.ParentProcessId) -and -not ($ids -contains [int]$p.ProcessId)) { $ids += [int]$p.ProcessId; $added = $true } }
    }
    return $ids
}

if (Test-Engine) { throw "something already answers on port $Port; stop it first" }

# the licence details in About are locked, so the MIT notice of Stirling-PDF must ship as a file
$licenceFile = Join-Path (Split-Path $DesktopExe) 'licenses\Stirling-PDF-LICENSE.txt'
Test-Check 'licence files are in the installation folder' ((Test-Path $licenceFile) -and ((Get-Content $licenceFile -Raw) -match 'Stirling PDF Inc')) $licenceFile

$saved = $env:ELECTRON_RUN_AS_NODE; $env:ELECTRON_RUN_AS_NODE = $null # VS Code sets it; the fuse ignores it anyway
# no update check during the test, so "no outbound connections" below stays a strict check
$env:ARKIVON_NO_UPDATE = '1'
$proc = Start-Process -FilePath $DesktopExe -PassThru
$env:ELECTRON_RUN_AS_NODE = $saved
Remove-Item Env:ARKIVON_NO_UPDATE
try {
    $ready = $false
    for ($i = 0; $i -lt $StartupSeconds; $i += 3) { Start-Sleep -Seconds 3; if (Test-Engine) { $ready = $true; break } }
    Test-Check 'desktop app starts its PDF engine' $ready "engine on 127.0.0.1:$Port"

    $tree = Get-Tree $proc.Id
    $engine = @(Get-CimInstance Win32_Process | Where-Object { ($tree -contains [int]$_.ProcessId) -and $_.Name -eq 'Arkivon Engine.exe' })
    # the jpackage launcher may run as two processes; all of them must be the bundled copy
    $bundledEngine = Join-Path (Split-Path $DesktopExe) 'resources\engine\Arkivon Engine.exe'
    $foreign = @($engine | Where-Object { $_.ExecutablePath -ne $bundledEngine })
    Test-Check 'engine is the bundled copy, started by the app' (($engine.Count -ge 1) -and ($foreign.Count -eq 0)) "$($engine.Count) process(es) from $bundledEngine"

    $window = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Seconds 2
        $titles = @(Get-Process -Id $tree -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | ForEach-Object MainWindowTitle)
        if ($titles -match 'Arkivon PDF Editor') { $window = $true; break }
    }
    Test-Check 'app window opens (not a browser tab)' $window ($titles -join ' | ')
    # only count browsers (or rundll32, the old way the engine opened one) launched by the app or
    # its engine; the user's own browser tabs do not matter
    $tree = Get-Tree $proc.Id
    $launched = @(Get-CimInstance Win32_Process | Where-Object { ($tree -contains [int]$_.ParentProcessId) -and $_.Name -in @('msedge.exe', 'chrome.exe', 'firefox.exe', 'rundll32.exe') })
    Test-Check 'no browser was started by the app' ($launched.Count -eq 0) (($launched | ForEach-Object Name) -join ', ')

    $seen = @{}
    for ($i = 0; $i -lt $WatchSeconds; $i += 2) {
        $tree = Get-Tree $proc.Id
        Get-NetTCPConnection -ErrorAction SilentlyContinue |
            Where-Object { ($tree -contains $_.OwningProcess) -and $_.State -ne 'Listen' -and $_.RemoteAddress -notin @('127.0.0.1', '::1', '0.0.0.0', '::') } |
            ForEach-Object { $seen["$($_.RemoteAddress):$($_.RemotePort)"] = $true }
        Start-Sleep -Seconds 2
    }
    Test-Check "no outbound connections from the app or engine in $WatchSeconds s" ($seen.Count -eq 0) (($seen.Keys) -join ', ')

    # closing the window must also stop the engine (no Java left running in the background)
    $main = Get-Process -Id $tree -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -match 'Arkivon PDF Editor' } | Select-Object -First 1
    if ($main) { [void]$main.CloseMainWindow() }
    $stopped = $false
    for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Seconds 1; if (-not (Test-Engine)) { $stopped = $true; break } }
    Start-Sleep -Seconds 2
    $left = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('Arkivon Engine.exe', 'tesseract.exe') })
    Test-Check 'closing the window stops the engine' ($stopped -and $left.Count -eq 0) "left running: $($left.Count)"
} finally {
    # every process started from the tested build, even if the app is stuck on an error dialog
    $engineExe = Join-Path (Split-Path $DesktopExe) 'resources\engine\Arkivon Engine.exe'
    Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -in @($DesktopExe, $engineExe) } |
        ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

if ($failures.Count) { throw "RESULT: FAIL ($($failures -join '; '))" }
Write-Host "RESULT: PASS"
