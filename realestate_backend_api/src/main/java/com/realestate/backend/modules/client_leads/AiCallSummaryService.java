package com.realestate.backend.modules.client_leads;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.realestate.backend.modules.client_leads.dto.AiCallSummaryRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiCallSummaryService {

    private final ObjectMapper objectMapper;
    private final AiSettingsService aiSettingsService;

    @Value("${app.ai.gemini-api-key:}")
    private String geminiApiKey;

    @Value("${app.ai.gemini-model:gemini-3.5-flash-lite}")
    private String geminiModel;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public Map<String, Object> summarizeCall(AiCallSummaryRequest req) {
        return summarizeCall(req, null);
    }

    public Map<String, Object> summarizeCall(AiCallSummaryRequest req, String companyId) {
        String transcript = req.getTranscript().trim();
        if (!aiSettingsService.isCloudSummaryEnabled(companyId)) {
            Map<String, Object> fallback = buildFallbackSummary(transcript, req);
            fallback.put("aiMode", "disabled");
            return fallback;
        }
        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                Map<String, Object> geminiResult = callGemini(transcript, req);
                if (geminiResult != null && !geminiResult.isEmpty()) {
                    geminiResult.put("aiMode", "gemini");
                    return geminiResult;
                }
            } catch (Exception e) {
                log.warn("Gemini call summary failed, using safe fallback: {}", e.getMessage());
            }
        }
        return buildFallbackSummary(transcript, req);
    }

    public Map<String, Object> summarizeAudio(
            byte[] audioBytes,
            String mimeType,
            String existingLeadName,
            String existingStage,
            String pastRemarks
    ) {
        return summarizeAudio(audioBytes, mimeType, existingLeadName, existingStage, pastRemarks, null);
    }

    public Map<String, Object> summarizeAudio(
            byte[] audioBytes,
            String mimeType,
            String existingLeadName,
            String existingStage,
            String pastRemarks,
            String companyId
    ) {
        if (!aiSettingsService.isCloudSummaryEnabled(companyId)) {
            Map<String, Object> disabled = new LinkedHashMap<>();
            disabled.put("aiMode", "disabled");
            disabled.put("clientName", safeStr(existingLeadName));
            disabled.put("unitType", "");
            disabled.put("budgetInr", 0);
            disabled.put("preferredLocation", "");
            disabled.put("stageId", existingStage != null && !existingStage.isBlank() ? existingStage : "new_lead");
            disabled.put("followUpDate", "");
            disabled.put("actionItem", "Cloud AI disabled by admin");
            disabled.put("smartRemark", "Call recording attached (cloud AI summary disabled by admin)");
            return disabled;
        }
        if (audioBytes == null || audioBytes.length == 0) {
            return Map.of("aiMode", "fallback", "smartRemark", "Call recorded (empty audio)");
        }
        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                Map<String, Object> res = callGeminiAudio(
                        audioBytes,
                        mimeType != null && !mimeType.isBlank() ? mimeType : "audio/mp4",
                        existingLeadName,
                        existingStage,
                        pastRemarks
                );
                if (res != null && !res.isEmpty()) {
                    res.put("aiMode", "gemini-audio");
                    return res;
                }
            } catch (Exception e) {
                log.warn("Gemini audio summary failed, using safe fallback: {}", e.getMessage());
            }
        }
        Map<String, Object> fallback = new LinkedHashMap<>();
        fallback.put("aiMode", "audio-fallback");
        fallback.put("clientName", safeStr(existingLeadName));
        fallback.put("unitType", "");
        fallback.put("budgetInr", 0);
        fallback.put("preferredLocation", "");
        fallback.put("stageId", existingStage != null && !existingStage.isBlank() ? existingStage : "new_lead");
        fallback.put("followUpDate", "");
        fallback.put("actionItem", "Review call recording");
        fallback.put("smartRemark", "Call recording attached (AI transcription unavailable offline)");
        return fallback;
    }

    private Map<String, Object> callGeminiAudio(
            byte[] audioBytes,
            String mimeType,
            String existingLeadName,
            String existingStage,
            String pastRemarks
    ) throws Exception {
        String today = LocalDate.now().toString();
        String prompt = """
                You are a Real Estate CRM Call Assistant for Indian property brokers.
                Today's Date: %s
                Listen carefully to the attached Hindi/Hinglish/English call recording audio and return ONLY valid JSON with these exact keys:
                {
                  "clientName": string or "",
                  "unitType": string (e.g. "2BHK", "3BHK", "4BHK", "5BHK", "Penthouse", "Duplex", "Villa", "Plot", "Shop", "Commercial", "Farmhouse", or any property type discussed),
                  "budgetInr": number (in INR, e.g. 8500000 for 85 lakh, 12000000 for 1.2 cr, 0 if not mentioned),
                  "preferredLocation": string or "",
                  "stageId": one of ["new_lead", "site_visit_scheduled", "token_biana_pending", "deal_closed"],
                  "followUpDate": ISO-8601 date string (YYYY-MM-DD) calculated relative to Today's Date (%s) if client says e.g. "kal" (+1 day), "parso" (+2 days), "teen din baad" (+3 days), "4 din baad" (+4 days), "agle hafte" (+7 days), or "" if no follow-up date mentioned,
                  "actionItem": short next action string in Hinglish (mention follow-up date if set),
                  "transcript": concise Hinglish summary of what was said,
                  "smartRemark": concise 2-line Hinglish CRM remark ONLY (never Devanagari script) summarizing requirement, quotation/budget, and next follow-up date
                }

                Existing Lead Name: %s
                Existing Stage: %s
                Past Remarks: %s
                """.formatted(
                today,
                today,
                safeStr(existingLeadName),
                safeStr(existingStage),
                safeStr(pastRemarks)
        );

        String base64Audio = Base64.getEncoder().encodeToString(audioBytes);
        Map<String, Object> payload = Map.of(
                "contents", List.of(Map.of(
                        "parts", List.of(
                                Map.of("text", prompt),
                                Map.of("inlineData", Map.of(
                                        "mimeType", mimeType,
                                        "data", base64Audio
                                ))
                        )
                )),
                "generationConfig", Map.of(
                        "temperature", 0.2,
                        "responseMimeType", "application/json"
                )
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                + geminiModel.trim() + ":generateContent?key=" + geminiApiKey.trim();

        HttpRequest httpReq = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                .build();

        HttpResponse<String> response = sendGeminiWithRetry(httpReq, "Gemini audio");
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("Gemini audio HTTP " + response.statusCode());
        }

        Map<String, Object> root = objectMapper.readValue(response.body(), new TypeReference<>() {});
        List<?> candidates = (List<?>) root.get("candidates");
        if (candidates == null || candidates.isEmpty()) return null;

        Map<?, ?> first = (Map<?, ?>) candidates.get(0);
        Map<?, ?> content = (Map<?, ?>) first.get("content");
        List<?> parts = content != null ? (List<?>) content.get("parts") : null;
        if (parts == null || parts.isEmpty()) return null;

        String rawText = String.valueOf(((Map<?, ?>) parts.get(0)).get("text")).trim();
        if (rawText.startsWith("```")) {
            rawText = rawText.replaceAll("^```(?:json)?\\s*", "").replaceAll("\\s*```$", "").trim();
        }
        return objectMapper.readValue(rawText, new TypeReference<>() {});
    }

    private Map<String, Object> callGemini(String transcript, AiCallSummaryRequest req) throws Exception {
        String today = LocalDate.now().toString();
        String prompt = """
                You are a Real Estate CRM Call Assistant for Indian property brokers.
                Today's Date: %s
                Analyze the following Hindi/Hinglish/English call transcript and return ONLY valid JSON with these exact keys:
                {
                  "clientName": string or "",
                  "unitType": string (e.g. "2BHK", "3BHK", "4BHK", "5BHK", "Penthouse", "Duplex", "Villa", "Plot", "Shop", "Commercial", "Farmhouse", "Showroom", or any specific property type mentioned),
                  "budgetInr": number (in INR, e.g. 8500000 for 85 lakh, 12000000 for 1.2 cr, 0 if not mentioned),
                  "preferredLocation": string or "",
                  "stageId": one of ["new_lead", "site_visit_scheduled", "token_biana_pending", "deal_closed"],
                  "followUpDate": ISO-8601 date string (YYYY-MM-DD) calculated relative to Today's Date (%s) if client says e.g. "kal" (+1 day), "parso" (+2 days), "teen din baad" (+3 days), "4 din baad" (+4 days), "agle hafte" (+7 days), or "" if no follow-up date mentioned,
                  "actionItem": short next action string in Hinglish (mention follow-up date if set),
                  "smartRemark": concise 2-line Hinglish CRM remark ONLY (never Devanagari script) summarizing requirement, budget, and next follow-up date
                }

                Existing Lead Name: %s
                Existing Stage: %s
                Past Remarks: %s

                Call Transcript:
                %s
                """.formatted(
                today,
                today,
                safeStr(req.getExistingLeadName()),
                safeStr(req.getExistingStage()),
                safeStr(req.getPastRemarks()),
                transcript
        );

        Map<String, Object> payload = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of(
                        "temperature", 0.2,
                        "responseMimeType", "application/json"
                )
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                + geminiModel.trim() + ":generateContent?key=" + geminiApiKey.trim();

        HttpRequest httpReq = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(payload)))
                .build();

        HttpResponse<String> response = sendGeminiWithRetry(httpReq, "Gemini");
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("Gemini HTTP " + response.statusCode());
        }

        Map<String, Object> root = objectMapper.readValue(response.body(), new TypeReference<>() {});
        List<?> candidates = (List<?>) root.get("candidates");
        if (candidates == null || candidates.isEmpty()) return null;

        Map<?, ?> first = (Map<?, ?>) candidates.get(0);
        Map<?, ?> content = (Map<?, ?>) first.get("content");
        List<?> parts = content != null ? (List<?>) content.get("parts") : null;
        if (parts == null || parts.isEmpty()) return null;

        String rawText = String.valueOf(((Map<?, ?>) parts.get(0)).get("text")).trim();
        if (rawText.startsWith("```")) {
            rawText = rawText.replaceAll("^```(?:json)?\\s*", "").replaceAll("\\s*```$", "").trim();
        }
        return objectMapper.readValue(rawText, new TypeReference<>() {});
    }

    private HttpResponse<String> sendGeminiWithRetry(HttpRequest httpReq, String label) throws Exception {
        long[] backoffsMs = {400L, 1000L};
        HttpResponse<String> response = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString());
        for (int attempt = 0; attempt < backoffsMs.length; attempt++) {
            int status = response.statusCode();
            if (status != 429 && status != 503) {
                return response;
            }
            log.warn("{} returned transient HTTP {}, retrying ({}/{})", label, status, attempt + 1, backoffsMs.length);
            Thread.sleep(backoffsMs[attempt]);
            response = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString());
        }
        return response;
    }

    private Map<String, Object> buildFallbackSummary(String transcript, AiCallSummaryRequest req) {
        String lower = transcript.toLowerCase();
        String unitType = extractFallbackUnitType(lower);
        double budgetInr = extractFallbackBudget(lower);
        String stageId = extractFallbackStage(lower, req.getExistingStage());

        String cleanedNote = transcript.length() > 220
                ? transcript.substring(0, 220).trim() + "..."
                : transcript;

        StringBuilder remark = new StringBuilder();
        if (!unitType.isBlank()) {
            remark.append("Requirement: ").append(unitType);
        }
        if (budgetInr > 0) {
            long lakhs = Math.round(budgetInr / 100000.0);
            if (!remark.isEmpty()) remark.append(" • ");
            remark.append("Budget: ").append(lakhs).append("L");
        }
        if (!remark.isEmpty()) remark.append(" | ");
        remark.append(cleanedNote);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("aiMode", "fallback");
        res.put("clientName", safeStr(req.getExistingLeadName()));
        res.put("unitType", unitType);
        res.put("budgetInr", budgetInr);
        res.put("preferredLocation", "");
        res.put("stageId", stageId);
        res.put("followUpDate", "");
        res.put("actionItem", "Follow up with matching " + (unitType.isBlank() ? "property" : unitType) + " options");
        res.put("smartRemark", remark.toString());
        return res;
    }

    private String extractFallbackUnitType(String lower) {
        Matcher bhk = Pattern.compile("(\\d+)\\s*(?:bhk|बीएचके)").matcher(lower);
        if (bhk.find()) return bhk.group(1) + "BHK";
        if (lower.contains("penthouse") || lower.contains("पेंटहाउस")) return "Penthouse";
        if (lower.contains("duplex") || lower.contains("डुप्लेक्स")) return "Duplex";
        if (lower.contains("farmhouse") || lower.contains("फार्महाउस")) return "Farmhouse";
        if (lower.contains("studio") || lower.contains("स्टूडियो")) return "Studio";
        if (lower.contains("showroom") || lower.contains("शोरूम")) return "Showroom";
        if (lower.contains("villa") || lower.contains("विला")) return "Villa";
        if (lower.contains("plot") || lower.contains("प्लॉट")) return "Plot";
        if (lower.contains("shop") || lower.contains("दुकान")) return "Shop";
        if (lower.contains("commercial") || lower.contains("कमर्शियल")) return "Commercial";
        return "";
    }

    private double extractFallbackBudget(String lower) {
        Matcher cr = Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*(?:cr|crore|crores|करोड़)").matcher(lower);
        if (cr.find()) {
            return Double.parseDouble(cr.group(1)) * 10000000.0;
        }
        Matcher lac = Pattern.compile("(\\d+(?:\\.\\d+)?)\\s*(?:l|lac|lakh|lakhs|लाख)").matcher(lower);
        if (lac.find()) {
            return Double.parseDouble(lac.group(1)) * 100000.0;
        }
        return 0;
    }

    private String extractFallbackStage(String lower, String existingStage) {
        if (lower.contains("registry") || lower.contains("रजिस्ट्री") || lower.contains("deal final")) {
            return "deal_closed";
        }
        if (lower.contains("token") || lower.contains("biana") || lower.contains("टोकन") || lower.contains("बयाना")) {
            return "token_biana_pending";
        }
        if (lower.contains("visit") || lower.contains("विजिट") || lower.contains("देखने")) {
            return "site_visit_scheduled";
        }
        return existingStage != null && !existingStage.isBlank() ? existingStage : "new_lead";
    }

    private String safeStr(String s) {
        return s == null ? "" : s.trim();
    }
}
