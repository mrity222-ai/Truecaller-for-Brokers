package com.realestate.backend.modules.orders;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.UUID;

@Entity
@Table(name = "booking_transactions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BookingTransaction {

    @Id
    private UUID id;

    @Column(nullable = false)
    private UUID companyId;

    private UUID orderId;

    private UUID brokerId;

    @Column(nullable = false, length = 50)
    private String referenceCode;

    @Column(nullable = false, length = 120)
    private String payerName;

    @Column(nullable = false, length = 40)
    private String transactionType;

    @Column(nullable = false, length = 30)
    private String paymentMode;

    @Column(nullable = false)
    private Double amountInr;

    @Column(nullable = false, length = 30)
    private String status;

    @Column(nullable = false)
    private LocalDate transactionDate;

    @Column(columnDefinition = "TEXT")
    private String notes;

    @Column(nullable = false)
    private LocalDateTime createdAt;
}
