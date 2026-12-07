# MUC: build the Windows installer of "Arkivon PDF Editor". The GitHub Actions workflow runs this same
# script, so a local run gives the same result as CI.
#
# Output in build\arkivon\:
#   Arkivon-PDF-Editor-Setup-<version>.exe     Windows installer (desktop window + PDF engine + Tesseract OCR)
#   SHA256SUMS.txt
#   Arkivon Engine\                  the engine alone (Java runtime, Tesseract), used by runtime-test.ps1
#   desktop\win-unpacked\            the installed layout, unpacked
#
# Usage (PowerShell, from the repo root):
#   .\scripts\arkivon\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
param(
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$MucBuild = 'arkivon.1'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
# Puppeteer (frontend devDependency, only for scripts/sample-pdf) would download Chrome during
# npm install; the installer never needs it, and a half-finished download breaks the build.
$env:PUPPETEER_SKIP_DOWNLOAD = 'true'

# The build cleans app\*\build. A running dev.ps1 (gradle bootRun) uses those folders and breaks
# when they are deleted under it, so refuse to build while it runs.
$bootRun = Get-CimInstance Win32_Process -Filter "Name='java.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -match 'bootRun' -and $_.CommandLine -match [regex]::Escape($root) }
if ($bootRun) {
    throw "dev.ps1 is running (gradle bootRun, PID $($bootRun.ProcessId -join ', ')). Stop it with Ctrl+C first."
}

if (-not $JavaHome -or -not (Test-Path "$JavaHome\bin\jpackage.exe")) {
    throw "JDK 25 (with jpackage) not found. Pass -JavaHome <folder> or set JAVA_HOME."
}
$env:JAVA_HOME = $JavaHome
$env:Path = "$JavaHome\bin;$env:Path"
$env:DISABLE_ADDITIONAL_FEATURES = 'true'

# Windows PowerShell 5.1 turns a native tool's stderr into errors when output is redirected,
# so judge native tools by their exit code only.
function Invoke-Native([string]$What, [scriptblock]$Command) {
    $saved = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try { & $Command } finally { $ErrorActionPreference = $saved }
    if ($LASTEXITCODE -ne 0) { throw "$What failed (exit $LASTEXITCODE)" }
}

# 1. One JAR with backend + frontend (core build only). Only the subprojects are cleaned, so
# build\ at the repo root (logs, earlier packages) is left alone.
Invoke-Native 'Gradle build' {
    & "$root\gradlew.bat" --no-daemon -PnoSpotless :common:clean :stirling-pdf:clean :stirling-pdf:bootJar -PbuildWithFrontend=true
}

$jar = Get-ChildItem "$root\app\core\build\libs\*.jar" | Where-Object { $_.Name -notlike '*-plain.jar' } | Select-Object -First 1
if (-not $jar) { throw "bootJar output not found in app\core\build\libs" }

# 2. Checks on the JAR before it is packaged
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($jar.FullName)
try {
    $names = $zip.Entries | ForEach-Object { $_.FullName }
    $bad = $names | Where-Object { $_ -match 'stirling/software/proprietary/|BOOT-INF/lib/proprietary' }
    if ($bad) { throw "Commercial (non-MIT) code found in the JAR: $($bad | Select-Object -First 3)" }
    $index = $zip.Entries | Where-Object { $_.FullName -eq 'BOOT-INF/classes/static/index.html' }
    if (-not $index) { throw "Frontend is missing from the JAR" }
    $reader = New-Object System.IO.StreamReader($index.Open())
    $html = $reader.ReadToEnd(); $reader.Close()
    if ($html -notmatch "connect-src 'self'") { throw "Content-Security-Policy is missing from index.html" }
} finally { $zip.Dispose() }
Write-Host "JAR checks passed: no commercial code, frontend and CSP present."

# 3. PDF engine: folder with its own Java runtime. It runs without a browser; the desktop
# window (step 5) shows it.
$version = (Select-String -Path "$root\build.gradle" -Pattern "^\s*version = '([0-9.]+)'").Matches[0].Groups[1].Value
$out = "$root\build\arkivon"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\input" | Out-Null
Copy-Item $jar.FullName "$out\input\mucpdf.jar"

# Java runtime with only the modules the engine uses (jdeps over the JAR and its libraries), plus
# the ones loaded at run time that jdeps cannot see: locale data (English and Indonesian only),
# extra charsets, zip file system, EC crypto, Windows certificate store. About 60 MB smaller than
# jpackage's default runtime. A missing module shows up as NoClassDefFoundError in the runtime test.
$modules = @(
    'java.base', 'java.compiler', 'java.datatransfer', 'java.desktop', 'java.instrument',
    'java.logging', 'java.management', 'java.naming', 'java.net.http', 'java.prefs', 'java.rmi',
    'java.scripting', 'java.security.jgss', 'java.security.sasl', 'java.sql', 'java.transaction.xa',
    'java.xml', 'java.xml.crypto', 'jdk.dynalink', 'jdk.jfr', 'jdk.management', 'jdk.unsupported',
    'jdk.xml.dom',
    'jdk.localedata', 'jdk.charsets', 'jdk.zipfs', 'jdk.crypto.ec', 'jdk.crypto.mscapi'
) -join ','

Invoke-Native 'jpackage' {
& "$JavaHome\bin\jpackage.exe" --type app-image --name "Arkivon Engine" --dest $out `
    --input "$out\input" --main-jar mucpdf.jar `
    --add-modules $modules `
    --jlink-options "--strip-native-commands --strip-debug --no-man-pages --no-header-files --include-locales=en,id" `
    --icon "$root\app\core\src\main\resources\static\favicon.ico" `
    --app-version $version --vendor "Arkivon" `
    --description "Arkivon PDF Editor engine (internal build of Stirling-PDF core)" `
    --java-options "-Dmucpdf.desktop=true" `
    --java-options "-Dserver.port=8766" `
    --java-options "-DBROWSER_OPEN=false"
}

# 4. Tesseract OCR engine next to the launcher (found through jpackage.app-path)
& "$PSScriptRoot\fetch-tesseract.ps1"
Copy-Item -Recurse "$root\build\tesseract" "$out\Arkivon Engine\tesseract"
if (-not (Test-Path "$out\Arkivon Engine\tesseract\tesseract.exe")) { throw "Tesseract was not copied into the engine" }

# 4b. Licence files in the installation folder (licenses\). The licence details in Settings > About
# are locked behind an administrator prompt, so the MIT notice of Stirling-PDF must also be here.
$licences = "$out\licenses"
New-Item -ItemType Directory -Force $licences | Out-Null
Copy-Item "$root\LICENSE" "$licences\Stirling-PDF-LICENSE.txt"
Copy-Item "$root\frontend\src\assets\fonts\OFL-PlusJakartaSans.txt" "$licences\OFL-PlusJakartaSans.txt"
Copy-Item "$root\frontend\src\assets\3rdPartyLicenses.json" "$licences\third-party-interface.json"
Copy-Item "$root\app\core\src\main\resources\static\3rdPartyLicenses.json" "$licences\third-party-engine.json"
@"
Arkivon PDF Editor - licences
=============================
Arkivon PDF Editor is published by Arkivon and is based on
Stirling-PDF (c) 2025 Stirling PDF Inc. Only the MIT-licensed parts of Stirling-PDF are included.

Stirling-PDF-LICENSE.txt     licence of Stirling-PDF (MIT)
third-party-interface.json   components of the app window (name, version, licence)
third-party-engine.json      components of the PDF engine (name, version, licence)
OFL-PlusJakartaSans.txt      font Plus Jakarta Sans (SIL Open Font License 1.1)

Other components carry their licences in their own folders:
resources\engine\tesseract\licenses\   Tesseract OCR (Apache License 2.0)
resources\engine\runtime\legal\        Java runtime (OpenJDK)
LICENSE.electron.txt, LICENSES.chromium.html   Electron and Chromium
"@ | Out-File -Encoding utf8 "$licences\README.txt"

# 5. Desktop window (Electron) + Windows installer (NSIS), with the engine as a resource
$appVersion = "$version-$MucBuild"
# the installer's firewall rules must leave exactly the licence server open (license-config.json)
. "$PSScriptRoot\server-ip.ps1"
$serverIp = Get-ArkivonServerIp
$nsh = Get-Content "$root\desktop\build-res\installer.nsh" -Raw
if ($nsh -notmatch [regex]::Escape("!define ARKIVON_OTHER_IPV4 ""$((Get-ArkivonOtherIpv4 $serverIp) -join ',')""")) {
    throw "desktop\build-res\installer.nsh: ARKIVON_OTHER_IPV4 does not match the server $serverIp in license-config.json"
}
$feed = (Get-Content "$root\desktop\package.json" -Raw | ConvertFrom-Json).build.publish[0].url
if (([Uri]$feed).Host -ne "$serverIp") { throw "desktop\package.json: update feed $feed is not on the server $serverIp" }
Push-Location "$root\desktop"
try {
    Invoke-Native 'npm ci (desktop)' { npm ci --no-audit --no-fund }
    # Electron's postinstall sometimes leaves the binary unpacked only halfway; finish it
    if (-not (Test-Path 'node_modules\electron\dist\electron.exe')) {
        Invoke-Native 'electron install' { node node_modules\electron\install.js }
    }
    Invoke-Native 'window size test' { node windowSize.test.js }
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false' # no code-signing certificate yet
    Invoke-Native 'electron-builder' { npx electron-builder --win nsis --publish=never "-c.extraMetadata.version=$appVersion" }
} finally { Pop-Location }
$setup = "$out\desktop\Arkivon-PDF-Editor-Setup-$appVersion.exe"
if (-not (Test-Path $setup)) { throw "Installer not found: $setup" }
Invoke-Native 'fuse check' { node "$PSScriptRoot\check-fuses.js" "$out\desktop\win-unpacked\Arkivon PDF Editor.exe" }

# 6. Installer next to its SHA-256, plus the update files (upload all four to the server's
#    /srv/arkivon/releases/<version>/, then "php artisan arkivon:release:publish <version>")
Copy-Item $setup $out
foreach ($f in "$setup.blockmap", "$out\desktop\latest.yml") {
    if (-not (Test-Path $f)) { throw "Update file not found: $f" }
    Copy-Item $f $out
}
$hash = (Get-FileHash "$out\Arkivon-PDF-Editor-Setup-$appVersion.exe" -Algorithm SHA256).Hash.ToLower()
$mapHash = (Get-FileHash "$out\Arkivon-PDF-Editor-Setup-$appVersion.exe.blockmap" -Algorithm SHA256).Hash.ToLower()
@("$hash  Arkivon-PDF-Editor-Setup-$appVersion.exe", "$mapHash  Arkivon-PDF-Editor-Setup-$appVersion.exe.blockmap") |
    Out-File -Encoding ascii "$out\SHA256SUMS.txt"
Write-Host "Done: $out\Arkivon-PDF-Editor-Setup-$appVersion.exe"
Write-Host "SHA-256: $hash"
Write-Host "Release files: Arkivon-PDF-Editor-Setup-$appVersion.exe, .exe.blockmap, latest.yml, SHA256SUMS.txt"
