package com.realestate.backend.modules.client_leads;

import com.realestate.backend.modules.client_leads.dto.AiCallSummaryRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/broker/ai")
@RequiredArgsConstructor
public class AiCallSummaryController {

    private final AiCallSummaryService aiCallSummaryService;
    private final AiSettingsService aiSettingsService;

    @GetMapping("/settings")
    public ResponseEntity<Map<String, Object>> getBrokerAiSettings(
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId
    ) {
        return ResponseEntity.ok(Map.of(
                "cloudSummaryEnabled", aiSettingsService.isCloudSummaryEnabled(authCompanyId)
        ));
    }

    @PostMapping("/summarize-call")
    public ResponseEntity<Map<String, Object>> summarizeCall(
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId,
            @Valid @RequestBody AiCallSummaryRequest req
    ) {
        return ResponseEntity.ok(aiCallSummaryService.summarizeCall(req, authCompanyId));
    }

    @PostMapping(value = "/summarize-audio", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> summarizeAudio(
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId,
            @RequestParam("audio") MultipartFile audio,
            @RequestParam(value = "existingLeadName", required = false) String existingLeadName,
            @RequestParam(value = "existingStage", required = false) String existingStage,
            @RequestParam(value = "pastRemarks", required = false) String pastRemarks
    ) throws IOException {
        return ResponseEntity.ok(
                aiCallSummaryService.summarizeAudio(
                        audio.getBytes(),
                        audio.getContentType(),
                        existingLeadName,
                        existingStage,
                        pastRemarks,
                        authCompanyId
                )
        );
    }
}
