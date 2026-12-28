package com.realestate.backend.common.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Arrays;

@Configuration
public class WebCorsConfig implements WebMvcConfigurer {

    @Value("${app.cors.allowed-origins:}")
    private String allowedOriginsRaw;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        if (allowedOriginsRaw == null || allowedOriginsRaw.isBlank()) {
            return;
        }
        String[] origins = Arrays.stream(allowedOriginsRaw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toArray(String[]::new);
        if (origins.length == 0) {
            return;
        }

        boolean hasWildcard = Arrays.stream(origins).anyMatch("*"::equals);
        var mapping = registry.addMapping("/api/**")
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .maxAge(3600);

        if (hasWildcard) {
            mapping.allowedOriginPatterns("*");
        } else {
            mapping.allowedOrigins(origins).allowCredentials(true);
        }

        var storyMapping = registry.addMapping("/s/**")
                .allowedMethods("GET", "OPTIONS")
                .allowedHeaders("*")
                .maxAge(3600);

        if (hasWildcard) {
            storyMapping.allowedOriginPatterns("*");
        } else {
            storyMapping.allowedOrigins(origins).allowCredentials(true);
        }
    }
}
