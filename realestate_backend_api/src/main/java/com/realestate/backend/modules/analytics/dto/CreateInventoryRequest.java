package com.realestate.backend.modules.analytics.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class CreateInventoryRequest {
    @NotBlank(message = "Project name is required")
    private String projectName;

    @NotBlank(message = "Unit number is required")
    private String unitNumber;

    @NotBlank(message = "Unit type is required")
    private String unitType;

    @NotNull(message = "Super area is required")
    @Min(value = 1, message = "Super area must be positive")
    private Double superAreaSqft;

    @NotNull(message = "Asking price is required")
    @Min(value = 1, message = "Asking price must be positive")
    private Double askingPriceInr;

    private String status = "AVAILABLE";
    private String location = "";
    private String customSpecsJson = "{}";
    private String imageUrlsJson = "[]";
    private boolean priceLocked = false;
    private String brokerId;
    private String companyId;
}
