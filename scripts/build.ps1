$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$webDir = Join-Path $repoRoot "realestate_web_react"
$backendDir = Join-Path $repoRoot "realestate_backend_api"
$staticDir = Join-Path $backendDir "src\main\resources\static"
$distDir = Join-Path $webDir "dist"

Write-Host "=== [1/3] Building React web panel ===" -ForegroundColor Cyan
Push-Location $webDir
try {
    if (Test-Path (Join-Path $webDir "package-lock.json")) {
        npm ci
    } else {
        npm install
    }
    if ($LASTEXITCODE -ne 0) { throw "npm install/ci failed with exit code $LASTEXITCODE" }

    npm run build
    if ($LASTEXITCODE -ne 0) { throw "React build failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}

Write-Host "=== [2/3] Copying React dist/ into backend static/ ===" -ForegroundColor Cyan
if (Test-Path $staticDir) {
    Remove-Item -Path $staticDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $staticDir | Out-Null
Copy-Item -Path (Join-Path $distDir "*") -Destination $staticDir -Recurse -Force

Write-Host "=== [3/3] Packaging Spring Boot JAR ===" -ForegroundColor Cyan
$mvnCmd = Get-Command mvn -ErrorAction SilentlyContinue
if ($mvnCmd) {
    Push-Location $backendDir
    try {
        mvn clean package -DskipTests
        if ($LASTEXITCODE -ne 0) { throw "Maven build failed with exit code $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
} elseif (Test-Path (Join-Path $backendDir "mvnw.cmd")) {
    Push-Location $backendDir
    try {
        & (Join-Path $backendDir "mvnw.cmd") clean package -DskipTests
        if ($LASTEXITCODE -ne 0) { throw "Maven Wrapper build failed with exit code $LASTEXITCODE" }
    } finally {
        Pop-Location
    }
} elseif (Get-Command docker -ErrorAction SilentlyContinue) {
    Write-Host "Local mvn not found; building JAR inside maven:3.9-eclipse-temurin-21 container..." -ForegroundColor Yellow
    $m2Cache = Join-Path $env:USERPROFILE ".m2"
    if (-not (Test-Path $m2Cache)) { New-Item -ItemType Directory -Force -Path $m2Cache | Out-Null }
    docker run --rm -v "${backendDir}:/app" -v "${m2Cache}:/root/.m2" -w /app maven:3.9-eclipse-temurin-21 mvn clean package -DskipTests
    if ($LASTEXITCODE -ne 0) { throw "Docker Maven build failed with exit code $LASTEXITCODE" }
} else {
    throw "Neither Maven (mvn), mvnw.cmd, nor Docker is available to package the Spring Boot JAR."
}

$jar = Get-ChildItem -Path (Join-Path $backendDir "target") -Filter "realestate-backend-api-*.jar" |
    Where-Object { $_.Name -notlike "*original*" } |
    Select-Object -First 1

if ($jar) {
    $sizeMb = [math]::Round($jar.Length / 1MB, 2)
    Write-Host "=== BUILD COMPLETE ===" -ForegroundColor Green
    Write-Host "JAR: $($jar.FullName) ($sizeMb MB)"
} else {
    throw "Expected JAR not found in $backendDir\target"
}
