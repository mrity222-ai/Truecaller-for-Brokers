package com.realestate.backend.modules.schedule;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface ScheduleEventRepository extends JpaRepository<ScheduleEvent, UUID> {
    List<ScheduleEvent> findByCompanyIdOrderByEventDateAscStartTimeAsc(UUID companyId);
}
