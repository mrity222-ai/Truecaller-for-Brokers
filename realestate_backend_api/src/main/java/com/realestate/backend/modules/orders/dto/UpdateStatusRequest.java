package com.realestate.backend.modules.orders.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class UpdateStatusRequest {
    private String companyId;

    @NotBlank(message = "Status is required")
    private String status;
}
