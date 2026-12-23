package com.realestate.backend.modules.schedule.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import java.time.LocalDate;
import java.util.UUID;

@Data
public class ScheduleRequest {
    private String companyId;
    private UUID brokerId;
    private UUID leadId;

    @NotBlank(message = "Title is required")
    private String title;

    @NotBlank(message = "Category is required")
    private String category;

    @NotBlank(message = "Schedule type is required")
    private String scheduleType;

    @NotNull(message = "Event date is required")
    private LocalDate eventDate;

    @NotBlank(message = "Start time is required")
    private String startTime;

    @NotBlank(message = "End time is required")
    private String endTime;

    private String participants;
    private String notes;
}
