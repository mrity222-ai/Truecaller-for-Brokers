package com.realestate.backend.modules.auth_tenant.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateProfileRequest {
    @NotBlank(message = "Full name is required")
    @Size(max = 100, message = "Full name must not exceed 100 characters")
    private String fullName;

    @Size(min = 4, max = 100, message = "New password/PIN must be at least 4 characters")
    private String newPassword;

    private Boolean localOnlyMode;

    // Admin-only company fields
    @Size(max = 150, message = "Company name must not exceed 150 characters")
    private String companyName;

    @Size(max = 60, message = "RERA number must not exceed 60 characters")
    private String reraRegistrationNumber;

    private Boolean cloudSyncEnforced;
}
