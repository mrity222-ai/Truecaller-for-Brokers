package com.realestate.backend.modules.stories;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.realestate.backend.modules.auth_tenant.BrokerUser;
import com.realestate.backend.modules.auth_tenant.BrokerUserRepository;
import com.realestate.backend.modules.inventory.InventoryRepository;
import com.realestate.backend.modules.inventory.InventoryUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class StoryService {

    private final StoryRepository storyRepository;
    private final InventoryRepository inventoryRepository;
    private final BrokerUserRepository brokerRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Transactional
    public String generateStoryLink(UUID unitId, UUID brokerId) {
        Optional<StoryLink> existing = storyRepository.findByUnitIdAndBrokerId(unitId, brokerId);
        if (existing.isPresent()) {
            return existing.get().getShortCode();
        }

        String shortCode = UUID.randomUUID().toString().substring(0, 6);
        StoryLink link = StoryLink.builder()
                .unitId(unitId)
                .brokerId(brokerId)
                .shortCode(shortCode)
                .viewCount(0)
                .whatsappClickCount(0)
                .expiresAt(LocalDateTime.now().plusDays(30))
                .createdAt(LocalDateTime.now())
                .build();

        storyRepository.save(link);
        return shortCode;
    }

    @Transactional
    public String getStoryMicrositeHtml(String shortCode) {
        Optional<StoryLink> linkOpt = storyRepository.findByShortCode(shortCode);
        if (linkOpt.isEmpty()) {
            return notFoundHtml();
        }

        StoryLink link = linkOpt.get();
        InventoryUnit unit = inventoryRepository.findById(link.getUnitId()).orElse(null);
        if (unit == null) {
            return notFoundHtml();
        }

        link.setViewCount(link.getViewCount() + 1);
        storyRepository.save(link);

        BrokerUser broker = brokerRepository.findById(link.getBrokerId()).orElse(null);

        String projectName = safe(unit.getProjectName());
        String unitNumber = safe(unit.getUnitNumber());
        String unitType = safe(unit.getUnitType());
        String location = safe(unit.getLocation());
        double price = unit.getAskingPriceInr() != null ? unit.getAskingPriceInr() : 0.0;
        double area = unit.getSuperAreaSqft() != null ? unit.getSuperAreaSqft() : 0.0;
        String status = safe(unit.getStatus());

        String statusBadgeHtml = "";
        if (!status.isEmpty()) {
            String prettyStatus = status.charAt(0) + status.substring(1).toLowerCase();
            statusBadgeHtml = "<span class=\"badge\">" + escapeHtml(prettyStatus) + "</span>";
        }

        String subtitleRaw = unitNumber;
        if (!location.isEmpty()) {
            subtitleRaw = subtitleRaw.isEmpty() ? location : subtitleRaw + " • " + location;
        }
        String subtitleHtml = subtitleRaw.isEmpty()
                ? ""
                : "<p class=\"subtitle\">" + escapeHtml(subtitleRaw) + "</p>";

        String priceHtml = "";
        String priceStr = "";
        if (price > 0) {
            priceStr = price >= 10000000
                    ? String.format("₹%.2f Cr", price / 10000000)
                    : String.format("₹%.0f Lakh", price / 100000);
            priceHtml = "<div class=\"price-tag\">" + escapeHtml(priceStr) + "</div>";
        }

        StringBuilder specsRows = new StringBuilder();
        if (!unitType.isEmpty()) {
            appendSpecRow(specsRows, "Configuration", unitType);
        }
        if (area > 0) {
            appendSpecRow(specsRows, "Super Built-up Area", String.format("%.0f sq.ft.", area));
        }

        if (unit.getCustomSpecsJson() != null && !unit.getCustomSpecsJson().isBlank()) {
            try {
                Map<String, Object> specs = objectMapper.readValue(
                        unit.getCustomSpecsJson(),
                        new TypeReference<LinkedHashMap<String, Object>>() {}
                );
                for (Map.Entry<String, Object> entry : specs.entrySet()) {
                    String label = formatSpecLabel(entry.getKey());
                    String value = entry.getValue() != null ? entry.getValue().toString().trim() : "";
                    if (!label.isEmpty() && !value.isEmpty()) {
                        appendSpecRow(specsRows, label, value);
                    }
                }
            } catch (Exception ignored) {
                // Skip malformed optional specs JSON
            }
        }

        List<String> imageUrls = Collections.emptyList();
        if (unit.getImageUrlsJson() != null && !unit.getImageUrlsJson().isBlank()) {
            try {
                imageUrls = objectMapper.readValue(unit.getImageUrlsJson(), new TypeReference<List<String>>() {});
            } catch (Exception ignored) {
                imageUrls = Collections.emptyList();
            }
        }
        StringBuilder galleryHtml = new StringBuilder();
        if (!imageUrls.isEmpty()) {
            galleryHtml.append("<div class=\"gallery\">");
            for (String imgUrl : imageUrls) {
                if (imgUrl != null && !imgUrl.isBlank()) {
                    galleryHtml.append("<img src=\"").append(escapeHtml(imgUrl.trim())).append("\" alt=\"Property\" />");
                }
            }
            galleryHtml.append("</div>");
        }

        String ctaHtml = "";
        if (broker != null && broker.getPhoneNumber() != null && !broker.getPhoneNumber().isBlank()) {
            String brokerName = safe(broker.getFullName()).isEmpty() ? "Broker" : safe(broker.getFullName());
            String cleanPhone = broker.getPhoneNumber().replaceAll("[^0-9]", "");
            if (!cleanPhone.isEmpty()) {
                ctaHtml = """
                        <a href="/s/%s/whatsapp" class="whatsapp-btn">
                            <span>💬 Chat on WhatsApp with %s</span>
                        </a>
                        """.formatted(escapeHtml(shortCode), escapeHtml(brokerName));
            }
        }

        String titleText = projectName.isEmpty() ? "Property Details" : projectName;
        String pageTitle = unitNumber.isEmpty() ? titleText : titleText + " - " + unitNumber;

        return """
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
            <title>%s</title>
            <style>
                * { box-sizing: border-box; margin: 0; padding: 0; }
                body { background: #000; color: #fff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; min-height: 100vh; }
                .story-container { max-width: 480px; min-height: 100vh; margin: 0 auto; position: relative; background: linear-gradient(180deg, rgba(15,76,129,0.9) 0%%, rgba(10,25,47,0.95) 100%%); display: flex; flex-direction: column; justify-content: space-between; padding: 24px 20px; gap: 16px; }
                .story-bar { display: flex; gap: 4px; margin-bottom: 16px; }
                .story-progress { height: 3px; flex: 1; background: rgba(255,255,255,0.3); border-radius: 2px; }
                .story-progress.active { background: #fff; }
                .badge { display: inline-block; background: #E5A93C; color: #000; padding: 4px 10px; border-radius: 20px; font-weight: bold; font-size: 12px; margin-bottom: 8px; }
                .title { font-size: 26px; font-weight: 800; line-height: 1.2; margin-bottom: 4px; }
                .subtitle { color: #ccc; font-size: 14px; margin-bottom: 12px; }
                .gallery { display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x mandatory; padding-bottom: 6px; }
                .gallery img { width: 85%%; height: 210px; object-fit: cover; border-radius: 14px; flex-shrink: 0; scroll-snap-align: start; border: 1px solid rgba(255,255,255,0.2); }
                .specs-card { background: rgba(255,255,255,0.08); backdrop-filter: blur(10px); border: 1px solid rgba(255,255,255,0.15); border-radius: 16px; padding: 18px; margin-bottom: 12px; }
                .spec-row { display: flex; justify-content: space-between; gap: 12px; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 14px; }
                .spec-row:last-child { border-bottom: none; }
                .spec-label { color: #aaa; }
                .spec-val { font-weight: bold; text-align: right; }
                .price-tag { font-size: 32px; font-weight: 800; color: #4ade80; margin-bottom: 8px; }
                .whatsapp-btn { display: flex; align-items: center; justify-content: center; gap: 10px; width: 100%%; background: #25D366; color: #000; text-decoration: none; padding: 16px; border-radius: 14px; font-weight: bold; font-size: 16px; box-shadow: 0 4px 15px rgba(37,211,102,0.4); }
                .broker-tag { text-align: center; font-size: 12px; color: #888; margin-top: 12px; }
            </style>
        </head>
        <body>
            <div class="story-container">
                <div>
                    <div class="story-bar">
                        <div class="story-progress active"></div>
                        <div class="story-progress active"></div>
                        <div class="story-progress"></div>
                    </div>
                    %s
                    <h1 class="title">%s</h1>
                    %s
                </div>

                %s

                <div class="specs-card">
                    %s
                    %s
                </div>

                <div>
                    %s
                    <p class="broker-tag">Shared via Broker CRM</p>
                </div>
            </div>
        </body>
        </html>
        """.formatted(
            escapeHtml(pageTitle),
            statusBadgeHtml,
            escapeHtml(titleText),
            subtitleHtml,
            galleryHtml.toString(),
            priceHtml,
            specsRows.toString(),
            ctaHtml
        );
    }

    @Transactional
    public Optional<String> recordWhatsappClickAndGetUrl(String shortCode) {
        Optional<StoryLink> linkOpt = storyRepository.findByShortCode(shortCode);
        if (linkOpt.isEmpty()) {
            return Optional.empty();
        }
        StoryLink link = linkOpt.get();
        InventoryUnit unit = inventoryRepository.findById(link.getUnitId()).orElse(null);
        BrokerUser broker = brokerRepository.findById(link.getBrokerId()).orElse(null);
        if (unit == null || broker == null || broker.getPhoneNumber() == null || broker.getPhoneNumber().isBlank()) {
            return Optional.empty();
        }
        String waUrl = buildWhatsappUrl(unit, broker);
        if (waUrl.isEmpty()) {
            return Optional.empty();
        }
        int current = link.getWhatsappClickCount() != null ? link.getWhatsappClickCount() : 0;
        link.setWhatsappClickCount(current + 1);
        storyRepository.save(link);
        return Optional.of(waUrl);
    }

    private String buildWhatsappUrl(InventoryUnit unit, BrokerUser broker) {
        String cleanPhone = broker.getPhoneNumber().replaceAll("[^0-9]", "");
        if (cleanPhone.isEmpty()) {
            return "";
        }
        String brokerName = safe(broker.getFullName()).isEmpty() ? "Broker" : safe(broker.getFullName());
        String projectName = safe(unit.getProjectName());
        String unitNumber = safe(unit.getUnitNumber());
        double price = unit.getAskingPriceInr() != null ? unit.getAskingPriceInr() : 0.0;
        String priceStr = price > 0
                ? (price >= 10000000
                        ? String.format("₹%.2f Cr", price / 10000000)
                        : String.format("₹%.0f Lakh", price / 100000))
                : "";

        StringBuilder msg = new StringBuilder("Hi ").append(brokerName).append(", I am interested in ");
        msg.append(projectName.isEmpty() ? "this property" : projectName);
        if (!unitNumber.isEmpty()) {
            msg.append(" (").append(unitNumber).append(")");
        }
        if (!priceStr.isEmpty()) {
            msg.append(" listed at ").append(priceStr);
        }
        msg.append(". Please share more details.");
        String encodedMsg = URLEncoder.encode(msg.toString(), StandardCharsets.UTF_8);
        return "https://wa.me/" + cleanPhone + "?text=" + encodedMsg;
    }

    private String notFoundHtml() {
        return "<html><body style='font-family:sans-serif;text-align:center;padding:50px;'><h2>Property Story Expired or Not Found</h2></body></html>";
    }

    private void appendSpecRow(StringBuilder sb, String label, String value) {
        sb.append("<div class=\"spec-row\"><span class=\"spec-label\">")
                .append(escapeHtml(label))
                .append("</span><span class=\"spec-val\">")
                .append(escapeHtml(value))
                .append("</span></div>");
    }

    private String formatSpecLabel(String rawKey) {
        if (rawKey == null) return "";
        String spaced = rawKey.trim()
                .replace('_', ' ')
                .replaceAll("([a-z])([A-Z])", "$1 $2");
        if (spaced.isEmpty()) return "";
        return Character.toUpperCase(spaced.charAt(0)) + spaced.substring(1);
    }

    private String safe(String s) {
        return s == null ? "" : s.trim();
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
