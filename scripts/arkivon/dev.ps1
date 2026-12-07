# MUC: run the app locally for testing, like "npm start".
#   Backend : http://127.0.0.1:8080  (Gradle bootRun, core build only)
#   Frontend: http://127.0.0.1:5173  (Vite dev server, hot reload)  <- open this one
# Press Ctrl+C to stop both.
#
# Usage (PowerShell, from the repo root):
#   .\scripts\arkivon\dev.ps1 -JavaHome "D:\Dana\tools\jdk-25.0.5.1+2"
param(
    [string]$JavaHome = $env:JAVA_HOME
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path

if (-not $JavaHome -or -not (Test-Path "$JavaHome\bin\java.exe")) {
    throw "JDK 25 not found. Pass -JavaHome <folder> or set JAVA_HOME."
}
$env:JAVA_HOME = $JavaHome
$env:Path = "$JavaHome\bin;$env:Path"
# Only the MIT-licensed core is built; the commercial layers are not in this fork.
$env:DISABLE_ADDITIONAL_FEATURES = 'true'

if (-not (Test-Path "$root\frontend\node_modules")) {
    Push-Location "$root\frontend"
    npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }
    Pop-Location
}

# OCR: the same Tesseract the packaged app ships (downloaded once into build\tesseract)
& "$PSScriptRoot\fetch-tesseract.ps1"
$env:ARKIVON_TESSERACT_DIR = "$root\build\tesseract"

Write-Host "Starting backend on http://127.0.0.1:8080 ..."
$backend = Start-Process -PassThru -NoNewWindow -FilePath "$root\gradlew.bat" `
    -ArgumentList '--no-daemon', '-PnoSpotless', ':stirling-pdf:bootRun' -WorkingDirectory $root

try {
    Write-Host "Starting frontend. Open http://127.0.0.1:5173 when Vite is ready (backend needs ~1 minute)."
    Push-Location "$root\frontend"
    npm run dev
} finally {
    Pop-Location
    # gradlew.bat starts java as a child, so stop the whole tree
    taskkill /PID $backend.Id /T /F | Out-Null
}
