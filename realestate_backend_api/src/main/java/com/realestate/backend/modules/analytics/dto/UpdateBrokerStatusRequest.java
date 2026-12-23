package com.realestate.backend.modules.analytics.dto;

import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateBrokerStatusRequest {
    private Boolean active;

    @Size(min = 4, max = 100, message = "PIN/Password must be at least 4 characters")
    private String pinOrPassword;
}
