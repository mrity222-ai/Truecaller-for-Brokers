package com.realestate.backend.modules.analytics;

import com.realestate.backend.modules.analytics.dto.*;
import com.realestate.backend.modules.client_leads.LeadEntity;
import com.realestate.backend.modules.inventory.InventoryUnit;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminManagementController {

    private final AdminManagementService adminManagementService;

    @GetMapping("/brokers")
    public ResponseEntity<List<Map<String, Object>>> listBrokers(@RequestParam(required = false) String companyId) {
        return ResponseEntity.ok(adminManagementService.listBrokers(companyId));
    }

    @PostMapping("/brokers")
    public ResponseEntity<Map<String, Object>> createBroker(@Valid @RequestBody CreateBrokerRequest req) {
        return ResponseEntity.ok(adminManagementService.createBroker(req));
    }

    @PatchMapping("/brokers/{id}/status")
    public ResponseEntity<Map<String, Object>> updateBrokerStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateBrokerStatusRequest req
    ) {
        return ResponseEntity.ok(adminManagementService.updateBrokerStatus(id, req));
    }

    @GetMapping("/inventory")
    public ResponseEntity<List<InventoryUnit>> listInventory(@RequestParam(required = false) String companyId) {
        return ResponseEntity.ok(adminManagementService.listInventory(companyId));
    }

    @GetMapping("/inventory/paged")
    public ResponseEntity<Page<InventoryUnit>> listInventoryPaged(
            @RequestParam(required = false) String companyId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(adminManagementService.listInventoryPaged(companyId, page, size));
    }

    @PostMapping("/inventory")
    public ResponseEntity<InventoryUnit> createInventory(@Valid @RequestBody CreateInventoryRequest req) {
        return ResponseEntity.ok(adminManagementService.createInventory(req));
    }

    @PatchMapping("/inventory/{id}")
    public ResponseEntity<InventoryUnit> updateInventory(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateInventoryRequest req
    ) {
        return ResponseEntity.ok(adminManagementService.updateInventory(id, req));
    }

    @GetMapping("/leads")
    public ResponseEntity<List<LeadEntity>> listAllLeads(@RequestParam(required = false) String companyId) {
        return ResponseEntity.ok(adminManagementService.listAllLeads(companyId));
    }

    @GetMapping("/leads/paged")
    public ResponseEntity<Page<LeadEntity>> listAllLeadsPaged(
            @RequestParam(required = false) String companyId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(adminManagementService.listAllLeadsPaged(companyId, page, size));
    }

    @PatchMapping("/leads/{id}/assign")
    public ResponseEntity<LeadEntity> assignLead(
            @PathVariable UUID id,
            @Valid @RequestBody AssignLeadRequest req
    ) {
        return ResponseEntity.ok(adminManagementService.assignLead(id, req));
    }

    @DeleteMapping("/leads/{id}")
    public ResponseEntity<Map<String, Object>> deleteLead(@PathVariable UUID id) {
        adminManagementService.deleteLead(id);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id.toString()));
    }
}
