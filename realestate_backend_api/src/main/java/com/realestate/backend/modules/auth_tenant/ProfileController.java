package com.realestate.backend.modules.auth_tenant;

import com.realestate.backend.common.security.PasswordHashService;
import com.realestate.backend.modules.auth_tenant.dto.UpdateProfileRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final BrokerUserRepository brokerUserRepository;
    private final CompanyRepository companyRepository;
    private final PasswordHashService passwordHashService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getProfile(HttpServletRequest request) {
        UUID userId = UUID.fromString(String.valueOf(request.getAttribute("authUserId")));
        BrokerUser user = brokerUserRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("User profile not found"));
        return ResponseEntity.ok(buildProfilePayload(user));
    }

    @PutMapping
    @Transactional
    public ResponseEntity<Map<String, Object>> updateProfile(
            HttpServletRequest request,
            @Valid @RequestBody UpdateProfileRequest req
    ) {
        UUID userId = UUID.fromString(String.valueOf(request.getAttribute("authUserId")));
        BrokerUser user = brokerUserRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("User profile not found"));

        user.setFullName(req.getFullName().trim());
        if (req.getLocalOnlyMode() != null) {
            user.setLocalOnlyMode(req.getLocalOnlyMode());
        }
        if (req.getNewPassword() != null && !req.getNewPassword().isBlank()) {
            user.setPinOrPassword(passwordHashService.hash(req.getNewPassword().trim()));
        }
        brokerUserRepository.save(user);

        if ("ADMIN".equalsIgnoreCase(user.getRole())) {
            Company company = user.getCompany();
            if (req.getCompanyName() != null && !req.getCompanyName().isBlank()) {
                company.setCompanyName(req.getCompanyName().trim());
            }
            if (req.getReraRegistrationNumber() != null) {
                company.setReraRegistrationNumber(req.getReraRegistrationNumber().trim());
            }
            if (req.getCloudSyncEnforced() != null) {
                company.setCloudSyncEnforced(req.getCloudSyncEnforced());
            }
            companyRepository.save(company);
        }

        return ResponseEntity.ok(buildProfilePayload(user));
    }

    private Map<String, Object> buildProfilePayload(BrokerUser user) {
        Company company = user.getCompany();
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("userId", user.getId());
        map.put("fullName", user.getFullName());
        map.put("phoneNumber", user.getPhoneNumber());
        map.put("role", user.getRole());
        map.put("active", user.isActive());
        map.put("localOnlyMode", user.isLocalOnlyMode());
        map.put("createdAt", user.getCreatedAt());
        map.put("companyId", company.getId());
        map.put("companyName", company.getCompanyName());
        map.put("reraRegistrationNumber", company.getReraRegistrationNumber() != null ? company.getReraRegistrationNumber() : "");
        map.put("cloudSyncEnforced", company.isCloudSyncEnforced());
        return map;
    }
}
