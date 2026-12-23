package com.realestate.backend.modules.client_leads.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiCallSummaryRequest {
    @NotBlank(message = "Transcript is required")
    @Size(max = 8000, message = "Transcript is too long")
    private String transcript;

    private String existingLeadName;
    private String existingStage;
    private String pastRemarks;
}
