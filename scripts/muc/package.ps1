# MUC: build the laptop app "MUC PDF" for Windows. The GitHub Actions workflow runs this same
# script, so a local run gives the same result as CI.
#
# Output in build\muc\:
#   MUC PDF\                         app folder with its own Java runtime and Tesseract OCR (run "MUC PDF.exe")
#   MUC-PDF-<version>-windows-x64.zip
#   SHA256SUMS.txt
#
# Usage (PowerShell, from the repo root):
#   .\scripts\muc\package.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
param(
    [string]$JavaHome = $env:JAVA_HOME,
    [string]$MucBuild = 'muc.1'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path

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

# 3. App folder with a bundled Java runtime
$version = (Select-String -Path "$root\build.gradle" -Pattern "^\s*version = '([0-9.]+)'").Matches[0].Groups[1].Value
$out = "$root\build\muc"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force "$out\input" | Out-Null
Copy-Item $jar.FullName "$out\input\mucpdf.jar"

Invoke-Native 'jpackage' {
& "$JavaHome\bin\jpackage.exe" --type app-image --name "MUC PDF" --dest $out `
    --input "$out\input" --main-jar mucpdf.jar `
    --icon "$root\app\core\src\main\resources\static\favicon.ico" `
    --app-version $version --vendor "PT Multi Utama Consultindo - IT Support" `
    --description "MUC PDF (internal build of Stirling-PDF core)" `
    --java-options "-Dmucpdf.desktop=true" `
    --java-options "-Dserver.port=8766" `
    --java-options "-DBROWSER_OPEN=true"
}

# 4. Tesseract OCR engine next to the launcher (found through jpackage.app-path)
& "$PSScriptRoot\fetch-tesseract.ps1"
Copy-Item -Recurse "$root\build\tesseract" "$out\MUC PDF\tesseract"
if (-not (Test-Path "$out\MUC PDF\tesseract\tesseract.exe")) { throw "Tesseract was not copied into the app" }

# 5. ZIP and SHA-256
$zipName = "MUC-PDF-$version-$MucBuild-windows-x64.zip"
# ZipFile reads with shared access, so an antivirus scan of the fresh JAR does not block it
[System.IO.Compression.ZipFile]::CreateFromDirectory("$out\MUC PDF", "$out\$zipName", [System.IO.Compression.CompressionLevel]::Optimal, $true)
$hash = (Get-FileHash "$out\$zipName" -Algorithm SHA256).Hash.ToLower()
"$hash  $zipName" | Out-File -Encoding ascii "$out\SHA256SUMS.txt"
Write-Host "Done: $out\$zipName"
Write-Host "SHA-256: $hash"
