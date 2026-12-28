package com.realestate.backend.modules.client_leads;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/ai")
@RequiredArgsConstructor
public class AdminAiSettingsController {

    private final AiSettingsService aiSettingsService;

    @GetMapping("/settings")
    public ResponseEntity<Map<String, Object>> getSettings(
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId
    ) {
        return ResponseEntity.ok(Map.of(
                "cloudSummaryEnabled", aiSettingsService.isCloudSummaryEnabled(authCompanyId)
        ));
    }

    @PutMapping("/settings")
    public ResponseEntity<Map<String, Object>> updateSettings(
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId,
            @RequestBody Map<String, Object> body
    ) {
        Object raw = body.get("cloudSummaryEnabled");
        if (raw == null) {
            throw new IllegalArgumentException("cloudSummaryEnabled boolean is required");
        }
        boolean enabled = Boolean.parseBoolean(String.valueOf(raw));
        aiSettingsService.setCloudSummaryEnabled(authCompanyId, enabled);
        return ResponseEntity.ok(Map.of("cloudSummaryEnabled", enabled));
    }
}
