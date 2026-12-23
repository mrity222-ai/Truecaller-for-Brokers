package com.realestate.backend.modules.orders;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface BookingTransactionRepository extends JpaRepository<BookingTransaction, UUID> {
    List<BookingTransaction> findByCompanyIdOrderByTransactionDateDescCreatedAtDesc(UUID companyId);
}
