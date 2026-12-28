package com.realestate.backend.modules.auth_tenant;

import com.realestate.backend.common.security.JwtTokenService;
import com.realestate.backend.common.security.LoginRateLimiter;
import com.realestate.backend.common.security.PasswordHashService;
import com.realestate.backend.modules.auth_tenant.dto.LoginRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final BrokerUserRepository brokerUserRepository;
    private final PasswordHashService passwordHashService;
    private final JwtTokenService jwtTokenService;
    private final LoginRateLimiter loginRateLimiter;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        String phone = request.getPhoneNumber().trim();
        String password = request.getPassword().trim();
        String clientIp = extractClientIp(httpRequest);

        if (!loginRateLimiter.allowAttempt(clientIp, phone)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("error", "Too many login attempts. Please wait a minute and try again."));
        }

        Optional<BrokerUser> userOpt = brokerUserRepository.findByPhoneNumber(phone);
        if (userOpt.isEmpty() && !phone.startsWith("+91")) {
            userOpt = brokerUserRepository.findByPhoneNumber("+91" + phone);
        }

        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid phone number or password"));
        }

        BrokerUser user = userOpt.get();
        if (!user.isActive()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("error", "Account is blocked by Admin. Please contact your manager."));
        }

        if (!passwordHashService.matches(password, user.getPinOrPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid phone number or password"));
        }

        loginRateLimiter.resetPhone(clientIp, phone);
        String token = jwtTokenService.generateToken(user.getId(), user.getRole(), user.getCompany().getId());

        return ResponseEntity.ok(Map.of(
                "token", token,
                "userId", user.getId(),
                "fullName", user.getFullName(),
                "phoneNumber", user.getPhoneNumber(),
                "role", user.getRole(),
                "companyId", user.getCompany().getId(),
                "companyName", user.getCompany().getCompanyName()
        ));
    }

    private String extractClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
