package com.realestate.backend.modules.orders;

import com.realestate.backend.modules.client_leads.LeadEntity;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Random;

@Service
@RequiredArgsConstructor
public class BookingOrderSyncService {

    private final BookingOrderRepository bookingOrderRepository;

    public void ensureOrderForWonLead(LeadEntity lead) {
        if (lead == null || !"deal_closed".equalsIgnoreCase(lead.getCurrentStageId())) {
            return;
        }
        if (bookingOrderRepository.findByLeadId(lead.getId()).isPresent()) {
            return;
        }

        String invType = lead.getInventoryType() != null && !lead.getInventoryType().isBlank()
                ? lead.getInventoryType().trim()
                : "Property";
        String loc = lead.getPreferredLocation() != null && !lead.getPreferredLocation().isBlank()
                ? lead.getPreferredLocation().trim()
                : "General";
        String orderNumber = "ORD-" + (1000 + new Random().nextInt(9000));

        BookingOrder order = BookingOrder.builder()
                .id(java.util.UUID.randomUUID())
                .companyId(lead.getCompanyId())
                .orderNumber(orderNumber)
                .leadId(lead.getId())
                .brokerId(lead.getBrokerId())
                .customerName(lead.getClientName() != null ? lead.getClientName() : lead.getClientPhone())
                .propertyLabel(invType + " - " + loc)
                .dealAmountInr(lead.getBudgetInr() != null ? lead.getBudgetInr() : 0.0)
                .tokenAmountInr(0.0)
                .status("TOKEN_LOCKED")
                .notes("Auto-generated from Deal Closed")
                .createdAt(LocalDateTime.now())
                .build();

        bookingOrderRepository.save(order);
    }
}
