package com.realestate.backend.modules.analytics;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/analytics")
@RequiredArgsConstructor
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    @GetMapping("/company/macro")
    public ResponseEntity<CompanyMacroMetricsDto> getCompanyMacroMetrics(
            @RequestAttribute("authCompanyId") String authCompanyId,
            @RequestParam(required = false) UUID companyId) {
        return ResponseEntity.ok(analyticsService.getCompanyMacroMetrics(UUID.fromString(authCompanyId.trim())));
    }

    @GetMapping("/company/spatial")
    public ResponseEntity<List<SpatialLocalityDto>> getSpatialLocalityHeatmap(
            @RequestAttribute("authCompanyId") String authCompanyId,
            @RequestParam(required = false) UUID companyId) {
        return ResponseEntity.ok(analyticsService.getSpatialLocalityHeatmap(UUID.fromString(authCompanyId.trim())));
    }

    @GetMapping("/brokers/performance")
    public ResponseEntity<List<BrokerPerformanceDto>> getBrokersPerformance(
            @RequestAttribute("authCompanyId") String authCompanyId,
            @RequestParam(required = false) UUID companyId) {
        return ResponseEntity.ok(analyticsService.getBrokersPerformance(UUID.fromString(authCompanyId.trim())));
    }
}
