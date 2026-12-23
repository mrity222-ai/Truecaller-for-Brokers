package com.realestate.backend.modules.analytics.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class AssignLeadRequest {
    @NotBlank(message = "Target brokerId is required")
    private String brokerId;
}
