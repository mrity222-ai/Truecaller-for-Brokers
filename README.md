# Broker CRM

Multi-tenant Broker CRM platform with a Spring Boot 3.4.5 backend (Java 21 + PostgreSQL 16 + Flyway), React web panel (embedded into the backend JAR), and Flutter Android app.

## Repository Layout

- `realestate_backend_api/` — Spring Boot 3.4.5 REST API, Flyway migrations (`src/main/resources/db/migration/`), JPA entities
- `realestate_web_react/` — React (Vite + Tailwind) Admin & Broker web panel
- `realestate_mobile_app/` — Flutter Android app (leads, inventory, call overlay, AI audio summary)
- `scripts/` — Unified build scripts (`build.ps1`, `build.sh`)
- `Dockerfile`, `docker-compose.yml`, `.env.example` — Production container setup with PostgreSQL 16

## Production Run (Docker Compose + PostgreSQL 16)

1. Copy `.env.example` to `.env` and fill in real values (especially `POSTGRES_PASSWORD`, `DB_PASSWORD`, `APP_JWT_SECRET`, `APP_BOOTSTRAP_ADMIN_PHONE`, `APP_BOOTSTRAP_ADMIN_PASSWORD`, `APP_CORS_ALLOWED_ORIGINS`, `APP_STORY_BASE_URL`, and optional `GEMINI_API_KEY`):

   ```bash
   cp .env.example .env
   ```

2. Build and start PostgreSQL 16 and the backend on port `8080`:

   ```bash
   docker compose up -d --build
   ```

   On first boot, Flyway applies `V1__init_schema.sql`, Hibernate validates the schema (`ddl-auto: validate`), and the initial `ADMIN` account is created from `APP_BOOTSTRAP_ADMIN_PHONE` / `APP_BOOTSTRAP_ADMIN_PASSWORD` (skipped with a warning if blank).

3. Verify health:

   - `GET http://localhost:8080/api/v1/health` → `{"status":"UP","database":"UP"}`
   - `GET http://localhost:8080/actuator/health` → `{"status":"UP"}`
   - Web panel: `http://localhost:8080/login`

Persistent data is stored in Docker volumes `pgdata` (PostgreSQL) and `uploads` (`/app/uploads`).

## Single Build Script (React + Backend JAR)

Builds the React app, copies `dist/` into `realestate_backend_api/src/main/resources/static/`, and packages the runnable Spring Boot JAR (uses local `mvn` / `mvnw`, or falls back to a `maven:3.9-eclipse-temurin-21` Docker container):

- **Windows (PowerShell):**

  ```powershell
  .\scripts\build.ps1
  ```

- **Linux / macOS:**

  ```bash
  ./scripts/build.sh
  ```

## Local Development

- **Backend (`dev` profile, H2 file DB):** runs on port `8080` with `spring.flyway.enabled=false` and `ddl-auto=update`. Set `GEMINI_API_KEY` in your environment for live Hinglish call summarization (default model: `gemini-3.5-flash-lite`).
- **Android debug with local backend:**

  ```bash
  adb reverse tcp:8080 tcp:8080
  cd realestate_mobile_app
  flutter run
  ```

  Cleartext HTTP is enabled **only** in debug builds (`android/app/src/debug/AndroidManifest.xml`). Release builds keep `usesCleartextTraffic="false"`.

## Android Release Build & Signing

1. Generate a release keystore outside the repository (never commit `*.jks` / `*.keystore`):

   ```bash
   keytool -genkey -v -keystore release-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias realestate_release
   ```

2. Copy `realestate_mobile_app/android/key.properties.example` to `realestate_mobile_app/android/key.properties` and fill in the credentials (or set `ANDROID_STORE_FILE`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` in CI).
3. Build the signed APK:

   ```bash
   cd realestate_mobile_app
   flutter build apk --release
   ```

Release builds fail fast if no release signing config is provided (they never fall back to debug signing).

## Security Notes

- The login rate limiter (`LoginRateLimiter.java`) keeps client IP addresses strictly in memory for a 60-second sliding window and never writes them to logs or the database.
- Cloud AI call summaries (Gemini) require broker consent in the mobile app and can be turned off server-wide (`APP_AI_CLOUD_SUMMARY_ENABLED=false`) or per company by an Admin in Profile settings.

## Support & Upgrade Plan

- **Current backend:** Spring Boot `3.4.5` (free OSS support ended **31 Dec 2025**; commercial support ends **31 Dec 2026**).
- **Last 3.x release:** Spring Boot `3.5.16` (free OSS support ended **30 Jun 2026**; commercial support through **30 Jun 2032**).
- **Recommended next step:** Plan a dedicated migration branch to **Spring Boot `4.x`** (active free OSS support line) with full PostgreSQL 16, Flyway, and API integration testing.
- **Gemini model:** Default `gemini-3.5-flash-lite` (configurable via `GEMINI_MODEL`).
