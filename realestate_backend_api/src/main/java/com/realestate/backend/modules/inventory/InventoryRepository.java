package com.realestate.backend.modules.inventory;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.UUID;

@Repository
public interface InventoryRepository extends JpaRepository<InventoryUnit, UUID> {
    List<InventoryUnit> findByCompanyId(UUID companyId);
    Page<InventoryUnit> findByCompanyId(UUID companyId, Pageable pageable);
    List<InventoryUnit> findByCompanyIdAndStatus(UUID companyId, String status);
}
