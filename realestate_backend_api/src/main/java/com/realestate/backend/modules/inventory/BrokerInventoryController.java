package com.realestate.backend.modules.inventory;

import com.realestate.backend.modules.analytics.AdminManagementService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/broker/inventory")
@RequiredArgsConstructor
public class BrokerInventoryController {

    @Value("${app.uploads.dir:/app/uploads}")
    private String uploadsDir;

    private final InventoryRepository inventoryRepository;
    private final AdminManagementService adminManagementService;

    private Path propertiesUploadDir() {
        return Paths.get(uploadsDir, "properties").toAbsolutePath().normalize();
    }

    @PostMapping("/upload-image")
    public ResponseEntity<Map<String, String>> uploadImage(@RequestParam("file") MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Image file is empty");
        }
        Path uploadDir = propertiesUploadDir();
        Files.createDirectories(uploadDir);
        String original = file.getOriginalFilename() != null ? file.getOriginalFilename() : "photo.jpg";
        String ext = ".jpg";
        int dotIdx = original.lastIndexOf('.');
        if (dotIdx >= 0 && dotIdx < original.length() - 1) {
            ext = original.substring(dotIdx).replaceAll("[^a-zA-Z0-9.]", "");
        }
        String fileName = UUID.randomUUID() + ext;
        Path target = uploadDir.resolve(fileName).normalize();
        if (!target.startsWith(uploadDir)) {
            throw new IllegalArgumentException("Invalid file name");
        }
        Files.write(target, file.getBytes());

        return ResponseEntity.ok(Map.of(
                "fileName", fileName,
                "url", "/api/v1/inventory/images/" + fileName
        ));
    }

    @PostMapping
    public ResponseEntity<InventoryUnit> createUnit(
            @RequestAttribute(value = "authUserId", required = false) String authUserId,
            @RequestAttribute(value = "authCompanyId", required = false) String authCompanyId,
            @RequestBody Map<String, Object> body
    ) {
        UUID cid = adminManagementService.resolveCompanyId(authCompanyId);
        UUID bid = (authUserId != null && !authUserId.isBlank()) ? UUID.fromString(authUserId.trim()) : null;

        String projectName = String.valueOf(body.getOrDefault("projectName", "Property")).trim();
        String unitNumber = String.valueOf(body.getOrDefault("unitNumber", "Unit")).trim();
        String unitType = String.valueOf(body.getOrDefault("unitType", "3BHK")).trim();
        double superArea = body.get("superAreaSqft") != null ? Double.parseDouble(String.valueOf(body.get("superAreaSqft"))) : 1200.0;
        double priceInr = body.get("askingPriceInr") != null ? Double.parseDouble(String.valueOf(body.get("askingPriceInr"))) : 5000000.0;
        String location = body.get("location") != null ? String.valueOf(body.get("location")).trim() : "";
        String status = body.get("status") != null ? String.valueOf(body.get("status")).trim().toUpperCase() : "AVAILABLE";
        String imageUrlsJson = body.get("imageUrlsJson") != null ? String.valueOf(body.get("imageUrlsJson")) : "[]";

        InventoryUnit unit = InventoryUnit.builder()
                .id(UUID.randomUUID())
                .companyId(cid)
                .brokerId(bid)
                .projectName(projectName)
                .unitNumber(unitNumber)
                .unitType(unitType)
                .superAreaSqft(superArea)
                .askingPriceInr(priceInr)
                .status(status)
                .location(location)
                .customSpecsJson("{}")
                .imageUrlsJson(imageUrlsJson)
                .priceLocked(false)
                .createdAt(LocalDateTime.now())
                .build();

        return ResponseEntity.ok(inventoryRepository.save(unit));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<InventoryUnit> updateUnit(
            @PathVariable UUID id,
            @RequestBody Map<String, Object> body
    ) {
        InventoryUnit unit = inventoryRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Inventory unit not found"));

        if (body.get("projectName") != null) unit.setProjectName(String.valueOf(body.get("projectName")).trim());
        if (body.get("unitNumber") != null) unit.setUnitNumber(String.valueOf(body.get("unitNumber")).trim());
        if (body.get("unitType") != null) unit.setUnitType(String.valueOf(body.get("unitType")).trim());
        if (body.get("superAreaSqft") != null) unit.setSuperAreaSqft(Double.parseDouble(String.valueOf(body.get("superAreaSqft"))));
        if (body.get("askingPriceInr") != null) unit.setAskingPriceInr(Double.parseDouble(String.valueOf(body.get("askingPriceInr"))));
        if (body.get("location") != null) unit.setLocation(String.valueOf(body.get("location")).trim());
        if (body.get("status") != null) unit.setStatus(String.valueOf(body.get("status")).trim().toUpperCase());
        if (body.get("imageUrlsJson") != null) unit.setImageUrlsJson(String.valueOf(body.get("imageUrlsJson")));

        return ResponseEntity.ok(inventoryRepository.save(unit));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteUnit(@PathVariable UUID id) {
        InventoryUnit unit = inventoryRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Inventory unit not found"));
        inventoryRepository.delete(unit);
        return ResponseEntity.ok(Map.of("deleted", true, "id", id));
    }
}
