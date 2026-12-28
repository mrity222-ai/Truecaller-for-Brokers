package com.realestate.backend.modules.client_leads;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiSettingsService {

    private final ObjectMapper objectMapper;

    @Value("${app.ai.cloud-summary-enabled:true}")
    private boolean defaultCloudSummaryEnabled;

    @Value("${app.uploads.dir:/app/uploads}")
    private String uploadsDir;

    private final Map<String, Boolean> cache = new ConcurrentHashMap<>();
    private volatile boolean loaded = false;

    private Path settingsFile() {
        return Paths.get(uploadsDir, "config", "ai-settings.json").toAbsolutePath().normalize();
    }

    private void ensureLoaded() {
        if (loaded) return;
        synchronized (this) {
            if (loaded) return;
            try {
                Path file = settingsFile();
                if (Files.exists(file)) {
                    Map<String, Boolean> stored = objectMapper.readValue(
                            Files.readString(file),
                            new TypeReference<Map<String, Boolean>>() {}
                    );
                    if (stored != null) {
                        cache.putAll(stored);
                    }
                }
            } catch (Exception e) {
                log.warn("Could not load AI settings file, using default: {}", e.getMessage());
            }
            loaded = true;
        }
    }

    public boolean isCloudSummaryEnabled(String companyId) {
        if (!defaultCloudSummaryEnabled) {
            return false;
        }
        ensureLoaded();
        String key = (companyId == null || companyId.isBlank()) ? "global" : companyId.trim();
        return cache.getOrDefault(key, true);
    }

    public synchronized void setCloudSummaryEnabled(String companyId, boolean enabled) {
        ensureLoaded();
        String key = (companyId == null || companyId.isBlank()) ? "global" : companyId.trim();
        cache.put(key, enabled);
        try {
            Path file = settingsFile();
            Files.createDirectories(file.getParent());
            Files.writeString(file, objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(cache));
        } catch (Exception e) {
            log.warn("Could not persist AI settings file: {}", e.getMessage());
        }
    }
}
