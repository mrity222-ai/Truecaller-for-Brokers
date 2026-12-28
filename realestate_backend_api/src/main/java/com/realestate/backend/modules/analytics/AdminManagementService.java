package com.realestate.backend.modules.analytics;

import com.realestate.backend.common.security.PasswordHashService;
import com.realestate.backend.modules.analytics.dto.*;
import com.realestate.backend.modules.auth_tenant.BrokerUser;
import com.realestate.backend.modules.auth_tenant.BrokerUserRepository;
import com.realestate.backend.modules.auth_tenant.Company;
import com.realestate.backend.modules.auth_tenant.CompanyRepository;
import com.realestate.backend.modules.client_leads.LeadEntity;
import com.realestate.backend.modules.client_leads.LeadInteractionRepository;
import com.realestate.backend.modules.client_leads.LeadRepository;
import com.realestate.backend.modules.inventory.InventoryRepository;
import com.realestate.backend.modules.inventory.InventoryUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class AdminManagementService {

    private final BrokerUserRepository brokerUserRepository;
    private final CompanyRepository companyRepository;
    private final InventoryRepository inventoryRepository;
    private final LeadRepository leadRepository;
    private final LeadInteractionRepository leadInteractionRepository;
    private final PasswordHashService passwordHashService;

    public UUID resolveCompanyId(String rawCompanyId) {
        if (rawCompanyId != null && !rawCompanyId.isBlank()) {
            return UUID.fromString(rawCompanyId.trim());
        }
        return companyRepository.findAll().stream()
                .findFirst()
                .map(Company::getId)
                .orElseThrow(() -> new NoSuchElementException("No company initialized"));
    }

    public List<Map<String, Object>> listBrokers(String companyId) {
        UUID cid = resolveCompanyId(companyId);
        List<BrokerUser> users = brokerUserRepository.findByCompanyId(cid);
        List<Map<String, Object>> result = new ArrayList<>();
        for (BrokerUser u : users) {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("id", u.getId());
            map.put("fullName", u.getFullName());
            map.put("phoneNumber", u.getPhoneNumber());
            map.put("role", u.getRole());
            map.put("active", u.isActive());
            map.put("localOnlyMode", u.isLocalOnlyMode());
            map.put("createdAt", u.getCreatedAt());
            result.add(map);
        }
        return result;
    }

    @Transactional
    public Map<String, Object> createBroker(CreateBrokerRequest req) {
        String phone = req.getPhoneNumber().trim();
        if (brokerUserRepository.findByPhoneNumber(phone).isPresent()) {
            throw new IllegalArgumentException("Phone number already registered");
        }

        UUID cid = resolveCompanyId(req.getCompanyId());
        Company company = companyRepository.findById(cid)
                .orElseThrow(() -> new NoSuchElementException("Company not found"));

        String normalizedRole = "ADMIN".equalsIgnoreCase(req.getRole()) ? "ADMIN" : "BROKER";
        if (req.getPinOrPassword() == null || req.getPinOrPassword().isBlank()) {
            throw new IllegalArgumentException("PIN/Password is required");
        }
        String rawPin = req.getPinOrPassword().trim();

        BrokerUser saved = brokerUserRepository.save(BrokerUser.builder()
                .company(company)
                .fullName(req.getFullName().trim())
                .phoneNumber(phone)
                .role(normalizedRole)
                .pinOrPassword(passwordHashService.hash(rawPin))
                .active(true)
                .localOnlyMode(false)
                .createdAt(LocalDateTime.now())
                .build());

        return Map.of(
                "id", saved.getId(),
                "fullName", saved.getFullName(),
                "phoneNumber", saved.getPhoneNumber(),
                "role", saved.getRole(),
                "active", saved.isActive()
        );
    }

    @Transactional
    public Map<String, Object> updateBrokerStatus(UUID id, UpdateBrokerStatusRequest req) {
        BrokerUser broker = brokerUserRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Broker not found"));

        if (req.getActive() != null) {
            broker.setActive(req.getActive());
        }
        if (req.getPinOrPassword() != null && !req.getPinOrPassword().isBlank()) {
            broker.setPinOrPassword(passwordHashService.hash(req.getPinOrPassword().trim()));
        }
        brokerUserRepository.save(broker);
        return Map.of("id", broker.getId(), "active", broker.isActive());
    }

    public List<InventoryUnit> listInventory(String companyId) {
        return inventoryRepository.findByCompanyId(resolveCompanyId(companyId));
    }

    public Page<InventoryUnit> listInventoryPaged(String companyId, int page, int size) {
        return inventoryRepository.findByCompanyId(
                resolveCompanyId(companyId),
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by(Sort.Direction.DESC, "createdAt"))
        );
    }

    @Transactional
    public InventoryUnit createInventory(CreateInventoryRequest req) {
        UUID cid = resolveCompanyId(req.getCompanyId());
        UUID brokerId = (req.getBrokerId() != null && !req.getBrokerId().isBlank())
                ? UUID.fromString(req.getBrokerId().trim())
                : null;

        InventoryUnit unit = InventoryUnit.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .brokerId(brokerId)
                .projectName(req.getProjectName().trim())
                .unitNumber(req.getUnitNumber().trim())
                .unitType(req.getUnitType().trim())
                .superAreaSqft(req.getSuperAreaSqft())
                .askingPriceInr(req.getAskingPriceInr())
                .status(req.getStatus() != null ? req.getStatus().trim().toUpperCase() : "AVAILABLE")
                .location(req.getLocation() != null ? req.getLocation().trim() : "")
                .customSpecsJson(req.getCustomSpecsJson() != null ? req.getCustomSpecsJson() : "{}")
                .imageUrlsJson(req.getImageUrlsJson() != null ? req.getImageUrlsJson() : "[]")
                .priceLocked(req.isPriceLocked())
                .createdAt(LocalDateTime.now())
                .build();

        return inventoryRepository.save(unit);
    }

    @Transactional
    public InventoryUnit updateInventory(UUID id, UpdateInventoryRequest req) {
        InventoryUnit unit = inventoryRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Inventory unit not found"));

        if (req.getStatus() != null) unit.setStatus(req.getStatus().trim().toUpperCase());
        if (req.getPriceLocked() != null) unit.setPriceLocked(req.getPriceLocked());
        if (req.getImageUrlsJson() != null) unit.setImageUrlsJson(req.getImageUrlsJson());
        if (req.getAskingPriceInr() != null) unit.setAskingPriceInr(req.getAskingPriceInr());
        if (req.getBrokerId() != null) {
            String bId = req.getBrokerId().trim();
            unit.setBrokerId(bId.isBlank() || "null".equalsIgnoreCase(bId) ? null : UUID.fromString(bId));
        }
        return inventoryRepository.save(unit);
    }

    public List<LeadEntity> listAllLeads(String companyId) {
        return leadRepository.findByCompanyId(resolveCompanyId(companyId));
    }

    public Page<LeadEntity> listAllLeadsPaged(String companyId, int page, int size) {
        return leadRepository.findByCompanyId(
                resolveCompanyId(companyId),
                PageRequest.of(Math.max(0, page), Math.min(100, Math.max(1, size)), Sort.by(Sort.Direction.DESC, "updatedAt"))
        );
    }

    @Transactional
    public LeadEntity assignLead(UUID id, AssignLeadRequest req) {
        LeadEntity lead = leadRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Lead not found"));

        lead.setBrokerId(UUID.fromString(req.getBrokerId().trim()));
        lead.setUpdatedAt(LocalDateTime.now());
        return leadRepository.save(lead);
    }

    @Transactional
    public void deleteLead(UUID id) {
        LeadEntity lead = leadRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Lead not found"));
        leadInteractionRepository.deleteAll(leadInteractionRepository.findByLeadId(lead.getId()));
        leadRepository.delete(lead);
    }
}
