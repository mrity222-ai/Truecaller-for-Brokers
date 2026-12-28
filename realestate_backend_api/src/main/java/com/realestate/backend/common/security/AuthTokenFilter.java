package com.realestate.backend.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;

@Component
@Order(1)
@RequiredArgsConstructor
public class AuthTokenFilter extends OncePerRequestFilter {

    private final JwtTokenService jwtTokenService;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();

        // Allow CORS preflight and non-protected routes
        if ("OPTIONS".equalsIgnoreCase(request.getMethod()) || !isProtectedApi(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            sendJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "Missing or invalid Authorization Bearer token");
            return;
        }

        String token = authHeader.substring(7).trim();
        Map<String, Object> claims = jwtTokenService.validateAndParse(token);
        if (claims == null) {
            sendJsonError(response, HttpServletResponse.SC_UNAUTHORIZED, "Session expired or invalid token");
            return;
        }

        String role = String.valueOf(claims.get("role"));
        if (isAdminOnlyMutationOrRoster(path, request.getMethod()) && !"ADMIN".equalsIgnoreCase(role)) {
            sendJsonError(response, HttpServletResponse.SC_FORBIDDEN, "Access denied: ADMIN role required");
            return;
        }

        request.setAttribute("authUserId", claims.get("sub"));
        request.setAttribute("authRole", role);
        request.setAttribute("authCompanyId", claims.get("companyId"));

        filterChain.doFilter(request, response);
    }

    private boolean isProtectedApi(String path) {
        return path.startsWith("/api/v1/admin")
                || path.startsWith("/api/v1/broker")
                || path.startsWith("/api/v1/sync")
                || path.startsWith("/api/v1/profile")
                || path.startsWith("/api/v1/analytics")
                || path.equals("/api/v1/stories/generate");
    }

    private boolean isAdminOnlyMutationOrRoster(String path, String method) {
        if (path.startsWith("/api/v1/admin/brokers")) return true;
        if (path.startsWith("/api/v1/admin/ai")) return true;
        if (path.startsWith("/api/v1/admin/leads/") && path.endsWith("/assign")) return true;
        if (path.startsWith("/api/v1/admin/inventory") && !"GET".equalsIgnoreCase(method)) return true;
        return false;
    }

    private void sendJsonError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json");
        response.getWriter().write("{\"status\":" + status + ",\"error\":\"" + message + "\"}");
    }
}
