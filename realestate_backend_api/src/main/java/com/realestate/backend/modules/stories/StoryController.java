package com.realestate.backend.modules.stories;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequiredArgsConstructor
public class StoryController {

    private final StoryService storyService;

    @Value("${app.story.base-url:http://localhost:8080/s/}")
    private String storyBaseUrl;

    @PostMapping("/api/v1/stories/generate")
    public ResponseEntity<Map<String, String>> generateStoryLink(
            @RequestParam UUID unitId,
            @RequestParam UUID brokerId) {
        String shortCode = storyService.generateStoryLink(unitId, brokerId);
        String normalizedBase = storyBaseUrl.endsWith("/") ? storyBaseUrl : storyBaseUrl + "/";
        String fullUrl = normalizedBase + shortCode;

        return ResponseEntity.ok(Map.of(
                "shortCode", shortCode,
                "storyUrl", fullUrl,
                "status", "ACTIVE"
        ));
    }

    @GetMapping(value = "/s/{shortCode}", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> viewPropertyStory(@PathVariable String shortCode) {
        String html = storyService.getStoryMicrositeHtml(shortCode);
        return ResponseEntity.ok(html);
    }

    @GetMapping("/s/{shortCode}/whatsapp")
    public ResponseEntity<Void> trackWhatsappClick(@PathVariable String shortCode) {
        Optional<String> waUrl = storyService.recordWhatsappClickAndGetUrl(shortCode);
        if (waUrl.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(waUrl.get()))
                .build();
    }
}
