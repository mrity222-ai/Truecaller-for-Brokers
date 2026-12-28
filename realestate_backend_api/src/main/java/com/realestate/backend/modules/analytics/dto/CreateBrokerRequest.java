package com.realestate.backend.modules.analytics.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CreateBrokerRequest {
    @NotBlank(message = "Full name is required")
    @Size(max = 100, message = "Full name must not exceed 100 characters")
    private String fullName;

    @NotBlank(message = "Phone number is required")
    @Size(min = 8, max = 20, message = "Phone number must be between 8 and 20 characters")
    private String phoneNumber;

    private String role = "BROKER";

    @NotBlank(message = "PIN/Password is required")
    @Size(min = 4, max = 100, message = "PIN/Password must be at least 4 characters")
    private String pinOrPassword;

    private String companyId;
}
