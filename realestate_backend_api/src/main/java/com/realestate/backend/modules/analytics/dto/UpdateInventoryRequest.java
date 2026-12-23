package com.realestate.backend.modules.analytics.dto;

import jakarta.validation.constraints.Min;
import lombok.Data;

@Data
public class UpdateInventoryRequest {
    private String status;
    private Boolean priceLocked;

    @Min(value = 1, message = "Asking price must be positive")
    private Double askingPriceInr;

    private String imageUrlsJson;
    private String brokerId;
}
