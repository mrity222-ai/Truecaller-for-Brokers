package com.realestate.backend.modules.orders.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import java.time.LocalDate;
import java.util.UUID;

@Data
public class CreateTransactionRequest {
    private String companyId;
    private UUID orderId;
    private UUID brokerId;

    @NotBlank(message = "Payer name is required")
    private String payerName;

    @NotBlank(message = "Transaction type is required")
    private String transactionType;

    @NotBlank(message = "Payment mode is required")
    private String paymentMode;

    @NotNull(message = "Amount is required")
    private Double amountInr;

    @NotBlank(message = "Status is required")
    private String status;

    @NotNull(message = "Transaction date is required")
    private LocalDate transactionDate;

    private String notes;
}
