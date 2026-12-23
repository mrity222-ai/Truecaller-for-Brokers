package com.realestate.backend.modules.orders;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BookingOrderRepository extends JpaRepository<BookingOrder, UUID> {
    List<BookingOrder> findByCompanyIdOrderByCreatedAtDesc(UUID companyId);
    Optional<BookingOrder> findByLeadId(UUID leadId);
}
