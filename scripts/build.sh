#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_DIR="${REPO_ROOT}/realestate_web_react"
BACKEND_DIR="${REPO_ROOT}/realestate_backend_api"
STATIC_DIR="${BACKEND_DIR}/src/main/resources/static"
DIST_DIR="${WEB_DIR}/dist"

echo "=== [1/3] Building React web panel ==="
cd "${WEB_DIR}"
if [ -f "package-lock.json" ]; then
  npm ci
else
  npm install
fi
npm run build

echo "=== [2/3] Copying React dist/ into backend static/ ==="
rm -rf "${STATIC_DIR}"
mkdir -p "${STATIC_DIR}"
cp -R "${DIST_DIR}/." "${STATIC_DIR}/"

echo "=== [3/3] Packaging Spring Boot JAR ==="
cd "${BACKEND_DIR}"
if command -v mvn >/dev/null 2>&1; then
  mvn clean package -DskipTests
elif [ -x "./mvnw" ]; then
  ./mvnw clean package -DskipTests
elif command -v docker >/dev/null 2>&1; then
  echo "Local mvn not found; building JAR inside maven:3.9-eclipse-temurin-21 container..."
  mkdir -p "${HOME}/.m2"
  docker run --rm -v "${BACKEND_DIR}:/app" -v "${HOME}/.m2:/root/.m2" -w /app maven:3.9-eclipse-temurin-21 mvn clean package -DskipTests
else
  echo "ERROR: Neither mvn, ./mvnw, nor docker is available." >&2
  exit 1
fi

echo "=== BUILD COMPLETE ==="
ls -lh "${BACKEND_DIR}"/target/realestate-backend-api-*.jar | grep -v original || true
