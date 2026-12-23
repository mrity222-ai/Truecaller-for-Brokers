package com.realestate.backend.modules.schedule;

import com.realestate.backend.modules.analytics.AdminManagementService;
import com.realestate.backend.modules.schedule.dto.ScheduleRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/schedules")
@RequiredArgsConstructor
public class ScheduleController {

    private final ScheduleEventRepository scheduleEventRepository;
    private final AdminManagementService adminManagementService;

    @GetMapping
    public ResponseEntity<List<ScheduleEvent>> listSchedules(@RequestParam(required = false) String companyId) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        return ResponseEntity.ok(scheduleEventRepository.findByCompanyIdOrderByEventDateAscStartTimeAsc(cid));
    }

    @PostMapping
    public ResponseEntity<ScheduleEvent> createSchedule(@Valid @RequestBody ScheduleRequest req) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        ScheduleEvent event = ScheduleEvent.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .brokerId(req.getBrokerId())
                .leadId(req.getLeadId())
                .title(req.getTitle().trim())
                .category(req.getCategory().trim())
                .scheduleType(req.getScheduleType().trim())
                .eventDate(req.getEventDate())
                .startTime(req.getStartTime().trim())
                .endTime(req.getEndTime().trim())
                .participants(req.getParticipants() != null ? req.getParticipants().trim() : "")
                .notes(req.getNotes() != null ? req.getNotes().trim() : "")
                .createdAt(LocalDateTime.now())
                .build();
        return ResponseEntity.ok(scheduleEventRepository.save(event));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ScheduleEvent> updateSchedule(
            @PathVariable UUID id,
            @Valid @RequestBody ScheduleRequest req
    ) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        ScheduleEvent existing = scheduleEventRepository.findById(id)
                .filter(e -> e.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Schedule event not found"));

        existing.setBrokerId(req.getBrokerId());
        existing.setLeadId(req.getLeadId());
        existing.setTitle(req.getTitle().trim());
        existing.setCategory(req.getCategory().trim());
        existing.setScheduleType(req.getScheduleType().trim());
        existing.setEventDate(req.getEventDate());
        existing.setStartTime(req.getStartTime().trim());
        existing.setEndTime(req.getEndTime().trim());
        existing.setParticipants(req.getParticipants() != null ? req.getParticipants().trim() : "");
        existing.setNotes(req.getNotes() != null ? req.getNotes().trim() : "");

        return ResponseEntity.ok(scheduleEventRepository.save(existing));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteSchedule(
            @PathVariable UUID id,
            @RequestParam(required = false) String companyId
    ) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        ScheduleEvent existing = scheduleEventRepository.findById(id)
                .filter(e -> e.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Schedule event not found"));
        scheduleEventRepository.delete(existing);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }
}
