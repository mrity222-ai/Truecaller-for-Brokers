package com.realestate.backend.modules.orders.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import java.util.UUID;

@Data
public class CreateOrderRequest {
    private String companyId;
    private UUID unitId;
    private UUID leadId;
    private UUID brokerId;

    @NotBlank(message = "Customer name is required")
    private String customerName;

    @NotBlank(message = "Property label is required")
    private String propertyLabel;

    @NotNull(message = "Deal amount is required")
    private Double dealAmountInr;

    @NotNull(message = "Token amount is required")
    private Double tokenAmountInr;

    @NotBlank(message = "Status is required")
    private String status;

    private String notes;
}
