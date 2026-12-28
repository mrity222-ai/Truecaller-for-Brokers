# Stage 1: Build React web panel
FROM node:20-alpine AS web-build
WORKDIR /web
COPY realestate_web_react/package.json realestate_web_react/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi
COPY realestate_web_react/ ./
RUN npm run build

# Stage 2: Build Spring Boot backend JAR with embedded React SPA
FROM maven:3.9-eclipse-temurin-21 AS backend-build
WORKDIR /backend
COPY realestate_backend_api/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY realestate_backend_api/src ./src
RUN rm -rf ./src/main/resources/static && mkdir -p ./src/main/resources/static
COPY --from=web-build /web/dist ./src/main/resources/static
RUN mvn -B -DskipTests clean package \
    && cp "$(ls /backend/target/realestate-backend-api-*.jar | grep -v '\.original$' | head -n 1)" /backend/app.jar

# Stage 3: Minimal Java 21 runtime
FROM eclipse-temurin:21-jre-alpine
RUN apk add --no-cache wget \
    && addgroup -S appgroup \
    && adduser -S appuser -G appgroup \
    && mkdir -p /app/uploads/properties \
    && chown -R appuser:appgroup /app

WORKDIR /app
COPY --from=backend-build --chown=appuser:appgroup /backend/app.jar /app/app.jar

ENV SPRING_PROFILES_ACTIVE=prod
ENV PORT=8080
ENV APP_UPLOADS_DIR=/app/uploads

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD wget -qO- http://localhost:${PORT}/api/v1/health | grep -q '"status":"UP"' || exit 1

ENTRYPOINT ["java", "-jar", "/app/app.jar"]
