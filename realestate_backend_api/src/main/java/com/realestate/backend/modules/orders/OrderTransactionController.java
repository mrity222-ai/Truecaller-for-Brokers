package com.realestate.backend.modules.orders;

import com.realestate.backend.modules.analytics.AdminManagementService;
import com.realestate.backend.modules.auth_tenant.BrokerUser;
import com.realestate.backend.modules.auth_tenant.BrokerUserRepository;
import com.realestate.backend.modules.client_leads.LeadEntity;
import com.realestate.backend.modules.client_leads.LeadInteraction;
import com.realestate.backend.modules.client_leads.LeadInteractionRepository;
import com.realestate.backend.modules.client_leads.LeadRepository;
import com.realestate.backend.modules.orders.dto.CreateOrderRequest;
import com.realestate.backend.modules.orders.dto.CreateTransactionRequest;
import com.realestate.backend.modules.orders.dto.UpdateStatusRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class OrderTransactionController {

    private final BookingOrderRepository bookingOrderRepository;
    private final BookingTransactionRepository bookingTransactionRepository;
    private final LeadInteractionRepository leadInteractionRepository;
    private final LeadRepository leadRepository;
    private final BrokerUserRepository brokerUserRepository;
    private final AdminManagementService adminManagementService;
    private final BookingOrderSyncService bookingOrderSyncService;

    @GetMapping("/orders")
    public ResponseEntity<List<BookingOrder>> listOrders(@RequestParam(required = false) String companyId) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        List<LeadEntity> companyLeads = leadRepository.findByCompanyId(cid);
        for (LeadEntity lead : companyLeads) {
            bookingOrderSyncService.ensureOrderForWonLead(lead);
        }
        return ResponseEntity.ok(bookingOrderRepository.findByCompanyIdOrderByCreatedAtDesc(cid));
    }

    @PostMapping("/orders")
    public ResponseEntity<BookingOrder> createOrder(@Valid @RequestBody CreateOrderRequest req) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        String orderNumber = "ORD-" + (1000 + new Random().nextInt(9000));
        BookingOrder order = BookingOrder.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .orderNumber(orderNumber)
                .unitId(req.getUnitId())
                .leadId(req.getLeadId())
                .brokerId(req.getBrokerId())
                .customerName(req.getCustomerName().trim())
                .propertyLabel(req.getPropertyLabel().trim())
                .dealAmountInr(req.getDealAmountInr())
                .tokenAmountInr(req.getTokenAmountInr())
                .status(req.getStatus().trim().toUpperCase())
                .notes(req.getNotes() != null ? req.getNotes().trim() : "")
                .createdAt(LocalDateTime.now())
                .build();
        return ResponseEntity.ok(bookingOrderRepository.save(order));
    }

    @PatchMapping("/orders/{id}/status")
    public ResponseEntity<BookingOrder> updateOrderStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateStatusRequest req
    ) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        BookingOrder existing = bookingOrderRepository.findById(id)
                .filter(o -> o.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Order not found"));
        existing.setStatus(req.getStatus().trim().toUpperCase());
        return ResponseEntity.ok(bookingOrderRepository.save(existing));
    }

    @DeleteMapping("/orders/{id}")
    public ResponseEntity<Map<String, Object>> deleteOrder(
            @PathVariable UUID id,
            @RequestParam(required = false) String companyId
    ) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        BookingOrder existing = bookingOrderRepository.findById(id)
                .filter(o -> o.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Order not found"));
        bookingOrderRepository.delete(existing);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }

    @GetMapping("/transactions")
    public ResponseEntity<List<BookingTransaction>> listTransactions(@RequestParam(required = false) String companyId) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        return ResponseEntity.ok(bookingTransactionRepository.findByCompanyIdOrderByTransactionDateDescCreatedAtDesc(cid));
    }

    @PostMapping("/transactions")
    public ResponseEntity<BookingTransaction> createTransaction(@Valid @RequestBody CreateTransactionRequest req) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        String refCode = "TXN-" + (10000 + new Random().nextInt(90000));
        BookingTransaction txn = BookingTransaction.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .orderId(req.getOrderId())
                .brokerId(req.getBrokerId())
                .referenceCode(refCode)
                .payerName(req.getPayerName().trim())
                .transactionType(req.getTransactionType().trim().toUpperCase())
                .paymentMode(req.getPaymentMode().trim().toUpperCase())
                .amountInr(req.getAmountInr())
                .status(req.getStatus().trim().toUpperCase())
                .transactionDate(req.getTransactionDate())
                .notes(req.getNotes() != null ? req.getNotes().trim() : "")
                .createdAt(LocalDateTime.now())
                .build();
        return ResponseEntity.ok(bookingTransactionRepository.save(txn));
    }

    @PatchMapping("/transactions/{id}/status")
    public ResponseEntity<BookingTransaction> updateTransactionStatus(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateStatusRequest req
    ) {
        UUID cid = adminManagementService.resolveCompanyId(req.getCompanyId());
        BookingTransaction existing = bookingTransactionRepository.findById(id)
                .filter(t -> t.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Transaction not found"));
        existing.setStatus(req.getStatus().trim().toUpperCase());
        return ResponseEntity.ok(bookingTransactionRepository.save(existing));
    }

    @DeleteMapping("/transactions/{id}")
    public ResponseEntity<Map<String, Object>> deleteTransaction(
            @PathVariable UUID id,
            @RequestParam(required = false) String companyId
    ) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        BookingTransaction existing = bookingTransactionRepository.findById(id)
                .filter(t -> t.getCompanyId().equals(cid))
                .orElseThrow(() -> new NoSuchElementException("Transaction not found"));
        bookingTransactionRepository.delete(existing);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }

    @GetMapping("/inbox")
    public ResponseEntity<List<Map<String, Object>>> listInbox(@RequestParam(required = false) String companyId) {
        UUID cid = adminManagementService.resolveCompanyId(companyId);
        List<LeadEntity> leads = leadRepository.findByCompanyId(cid);
        List<BrokerUser> brokers = brokerUserRepository.findByCompanyId(cid);

        Map<UUID, LeadEntity> leadMap = new HashMap<>();
        for (LeadEntity l : leads) {
            leadMap.put(l.getId(), l);
        }
        Map<UUID, BrokerUser> brokerMap = new HashMap<>();
        for (BrokerUser b : brokers) {
            brokerMap.put(b.getId(), b);
        }

        List<LeadInteraction> allInteractions = leadInteractionRepository.findAll();
        allInteractions.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        List<Map<String, Object>> feed = new ArrayList<>();
        for (LeadInteraction item : allInteractions) {
            LeadEntity lead = leadMap.get(item.getLeadId());
            BrokerUser broker = brokerMap.get(item.getBrokerId());
            if (lead == null && broker == null) continue;

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", item.getId());
            row.put("leadId", item.getLeadId());
            row.put("clientName", lead != null ? lead.getClientName() : item.getClientPhone());
            row.put("clientPhone", item.getClientPhone());
            row.put("preferredLocation", lead != null ? lead.getPreferredLocation() : "");
            row.put("brokerId", item.getBrokerId());
            row.put("brokerName", broker != null ? broker.getFullName() : "Broker");
            row.put("durationSeconds", item.getDurationSeconds());
            row.put("summary", item.getHindiSummary() != null ? item.getHindiSummary() : "");
            row.put("actionItem", item.getActionItem() != null ? item.getActionItem() : "");
            row.put("followUpDate", item.getFollowUpDate());
            row.put("createdAt", item.getCreatedAt());
            feed.add(row);
        }
        return ResponseEntity.ok(feed);
    }
}
