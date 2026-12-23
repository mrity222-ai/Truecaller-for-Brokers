package com.realestate.backend.modules.client_leads;

import com.realestate.backend.modules.analytics.AdminManagementService;
import com.realestate.backend.modules.orders.BookingOrderSyncService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/v1/broker")
@RequiredArgsConstructor
public class BrokerPortalController {

    private final LeadRepository leadRepository;
    private final LeadInteractionRepository leadInteractionRepository;
    private final AdminManagementService adminManagementService;
    private final BookingOrderSyncService bookingOrderSyncService;

    private UUID resolveCompanyId(String authCompanyId) {
        return adminManagementService.resolveCompanyId(authCompanyId);
    }

    private UUID resolveBrokerId(String authUserId, UUID fallbackBrokerId) {
        if (fallbackBrokerId != null) return fallbackBrokerId;
        if (authUserId != null && !authUserId.isBlank()) {
            return UUID.fromString(authUserId.trim());
        }
        return UUID.randomUUID();
    }

    private Map<String, Object> toLeadPayload(LeadEntity lead, List<LeadInteraction> interactions) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", lead.getId());
        map.put("companyId", lead.getCompanyId());
        map.put("brokerId", lead.getBrokerId());
        map.put("clientName", lead.getClientName());
        map.put("clientPhone", lead.getClientPhone());
        map.put("currentStageId", lead.getCurrentStageId());
        map.put("budgetInr", lead.getBudgetInr());
        map.put("preferredLocation", lead.getPreferredLocation());
        map.put("inventoryType", lead.getInventoryType());
        map.put("customStageDataJson", lead.getCustomStageDataJson());
        map.put("lastContactedAt", lead.getLastContactedAt());
        map.put("createdAt", lead.getCreatedAt());
        map.put("updatedAt", lead.getUpdatedAt());

        List<LeadInteraction> sorted = new ArrayList<>(interactions);
        sorted.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));
        map.put("interactions", sorted);
        return map;
    }

    @GetMapping("/leads")
    public ResponseEntity<List<Map<String, Object>>> listMyLeads(
            @RequestAttribute(value = "authUserId", required = false) String authUserId,
            @RequestAttribute(value = "authRole", required = false) String authRole,
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId
    ) {
        UUID cid = resolveCompanyId(authCompanyId);
        List<LeadEntity> leads;
        if ("BROKER".equalsIgnoreCase(authRole) && authUserId != null && !authUserId.isBlank()) {
            leads = leadRepository.findByBrokerId(UUID.fromString(authUserId));
        } else {
            leads = leadRepository.findByCompanyId(cid);
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (LeadEntity lead : leads) {
            List<LeadInteraction> interactions = leadInteractionRepository.findByLeadId(lead.getId());
            result.add(toLeadPayload(lead, interactions));
        }
        return ResponseEntity.ok(result);
    }

    @PostMapping("/leads")
    public ResponseEntity<Map<String, Object>> createLead(
            @RequestAttribute(value = "authUserId", required = false) String authUserId,
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId,
            @RequestBody Map<String, Object> body
    ) {
        UUID cid = resolveCompanyId(authCompanyId);
        UUID bid = resolveBrokerId(authUserId, null);
        LocalDateTime now = LocalDateTime.now();

        String clientName = String.valueOf(body.getOrDefault("clientName", "New Customer")).trim();
        String clientPhone = String.valueOf(body.getOrDefault("clientPhone", "")).trim();
        String stageId = String.valueOf(body.getOrDefault("currentStageId", "new_lead")).trim();
        double budgetInr = body.get("budgetInr") != null ? Double.parseDouble(String.valueOf(body.get("budgetInr"))) : 0.0;
        String location = body.get("preferredLocation") != null ? String.valueOf(body.get("preferredLocation")).trim() : "";
        String invType = body.get("inventoryType") != null ? String.valueOf(body.get("inventoryType")).trim() : "3BHK";
        String customJson = body.get("customStageDataJson") != null ? String.valueOf(body.get("customStageDataJson")) : "{}";
        String initialNote = body.get("notes") != null ? String.valueOf(body.get("notes")).trim() : "";

        LeadEntity lead = LeadEntity.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .brokerId(bid)
                .clientName(clientName)
                .clientPhone(clientPhone)
                .currentStageId(stageId)
                .budgetInr(budgetInr)
                .preferredLocation(location)
                .inventoryType(invType)
                .customStageDataJson(customJson)
                .syncVersion(1)
                .lastContactedAt(now)
                .createdAt(now)
                .updatedAt(now)
                .build();

        LeadEntity saved = leadRepository.save(lead);
        bookingOrderSyncService.ensureOrderForWonLead(saved);
        List<LeadInteraction> interactions = new ArrayList<>();
        if (!initialNote.isEmpty()) {
            LeadInteraction entry = LeadInteraction.builder()
                    .id(UUID.randomUUID())
                    .leadId(saved.getId())
                    .brokerId(bid)
                    .clientPhone(saved.getClientPhone())
                    .durationSeconds(0)
                    .hindiSummary(initialNote)
                    .actionItem("Initial Inquiry")
                    .createdAt(now)
                    .build();
            interactions.add(leadInteractionRepository.save(entry));
        }

        return ResponseEntity.ok(toLeadPayload(saved, interactions));
    }

    @PatchMapping("/leads/{id}")
    public ResponseEntity<Map<String, Object>> updateLead(
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body
    ) {
        LeadEntity lead = leadRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Lead not found"));

        if (body.containsKey("clientPhone") && body.get("clientPhone") != null) {
            lead.setClientPhone(String.valueOf(body.get("clientPhone")).trim());
        }
        if (body.containsKey("currentStageId") && body.get("currentStageId") != null) {
            lead.setCurrentStageId(String.valueOf(body.get("currentStageId")).trim());
        }
        if (body.containsKey("budgetInr") && body.get("budgetInr") != null) {
            lead.setBudgetInr(Double.parseDouble(String.valueOf(body.get("budgetInr"))));
        }
        if (body.containsKey("preferredLocation") && body.get("preferredLocation") != null) {
            lead.setPreferredLocation(String.valueOf(body.get("preferredLocation")).trim());
        }
        if (body.containsKey("inventoryType") && body.get("inventoryType") != null) {
            lead.setInventoryType(String.valueOf(body.get("inventoryType")).trim());
        }
        if (body.containsKey("customStageDataJson") && body.get("customStageDataJson") != null) {
            lead.setCustomStageDataJson(String.valueOf(body.get("customStageDataJson")));
        }
        lead.setSyncVersion((lead.getSyncVersion() != null ? lead.getSyncVersion() : 1) + 1);
        lead.setUpdatedAt(LocalDateTime.now());

        LeadEntity saved = leadRepository.save(lead);
        bookingOrderSyncService.ensureOrderForWonLead(saved);
        List<LeadInteraction> interactions = leadInteractionRepository.findByLeadId(saved.getId());
        return ResponseEntity.ok(toLeadPayload(saved, interactions));
    }

    @PostMapping("/leads/{id}/interactions")
    public ResponseEntity<Map<String, Object>> addInteraction(
            @PathVariable UUID id,
            @RequestAttribute(value = "authUserId", required = false) String authUserId,
            @RequestBody Map<String, Object> body
    ) {
        LeadEntity lead = leadRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Lead not found"));
        UUID bid = resolveBrokerId(authUserId, lead.getBrokerId());
        LocalDateTime now = LocalDateTime.now();

        String note = body.get("note") != null ? String.valueOf(body.get("note")).trim() : "";
        String disposition = body.get("disposition") != null ? String.valueOf(body.get("disposition")).trim() : "Call Logged";
        String followUp = body.get("followUp") != null ? String.valueOf(body.get("followUp")).trim() : "";
        String nextStageId = body.get("nextStageId") != null ? String.valueOf(body.get("nextStageId")).trim() : "";

        String actionLabel = followUp.isEmpty() ? disposition : disposition + " | " + followUp;

        LeadInteraction entry = LeadInteraction.builder()
                .id(UUID.randomUUID())
                .leadId(lead.getId())
                .brokerId(bid)
                .clientPhone(lead.getClientPhone())
                .durationSeconds(0)
                .hindiSummary(note.isEmpty() ? disposition : note)
                .actionItem(actionLabel)
                .createdAt(now)
                .build();
        leadInteractionRepository.save(entry);

        if (!nextStageId.isEmpty()) {
            lead.setCurrentStageId(nextStageId);
        }
        lead.setLastContactedAt(now);
        lead.setUpdatedAt(now);
        lead.setSyncVersion((lead.getSyncVersion() != null ? lead.getSyncVersion() : 1) + 1);
        LeadEntity savedLead = leadRepository.save(lead);
        bookingOrderSyncService.ensureOrderForWonLead(savedLead);

        List<LeadInteraction> interactions = leadInteractionRepository.findByLeadId(savedLead.getId());
        return ResponseEntity.ok(toLeadPayload(savedLead, interactions));
    }

    @DeleteMapping("/leads/{id}")
    public ResponseEntity<Map<String, Object>> deleteLead(
            @PathVariable UUID id,
            @RequestAttribute(value = "authUserId", required = false) String authUserId,
            @RequestAttribute(value = "authRole", required = false) String authRole
    ) {
        LeadEntity lead = leadRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Lead not found"));
        if ("BROKER".equalsIgnoreCase(authRole) && authUserId != null && !authUserId.isBlank()) {
            if (lead.getBrokerId() != null && !lead.getBrokerId().toString().equalsIgnoreCase(authUserId.trim())) {
                return ResponseEntity.status(403).body(Map.of("error", "Not authorized to delete this lead"));
            }
        }
        leadInteractionRepository.deleteAll(leadInteractionRepository.findByLeadId(lead.getId()));
        leadRepository.delete(lead);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id.toString()));
    }
}
