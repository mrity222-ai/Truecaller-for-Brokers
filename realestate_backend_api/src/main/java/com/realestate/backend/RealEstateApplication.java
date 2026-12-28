package com.realestate.backend;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import com.realestate.backend.common.security.PasswordHashService;
import com.realestate.backend.modules.auth_tenant.Company;
import com.realestate.backend.modules.auth_tenant.BrokerUser;
import com.realestate.backend.modules.auth_tenant.CompanyRepository;
import com.realestate.backend.modules.auth_tenant.BrokerUserRepository;

import java.time.LocalDateTime;

@SpringBootApplication
@Slf4j
public class RealEstateApplication {

    public static void main(String[] args) {
        SpringApplication.run(RealEstateApplication.class, args);
    }

    @Bean
    CommandLineRunner seedRootAdmin(
            CompanyRepository companyRepo,
            BrokerUserRepository brokerRepo,
            PasswordHashService passwordHashService,
            @Value("${app.bootstrap.company-name:Truecaller-for-Brokers}") String companyName,
            @Value("${app.bootstrap.admin-name:System Admin}") String adminName,
            @Value("${app.bootstrap.admin-phone:}") String adminPhone,
            @Value("${app.bootstrap.admin-password:}") String adminPassword
    ) {
        return args -> {
            Company company;
            if (companyRepo.count() == 0) {
                company = Company.builder()
                        .companyName(companyName.isBlank() ? "Truecaller-for-Brokers" : companyName.trim())
                        .reraRegistrationNumber("RERA-PENDING")
                        .createdAt(LocalDateTime.now())
                        .build();
                company = companyRepo.save(company);
            } else {
                company = companyRepo.findAll().get(0);
            }

            if (brokerRepo.count() == 0) {
                if (adminPhone == null || adminPhone.isBlank() || adminPassword == null || adminPassword.isBlank()) {
                    log.warn("No bootstrap admin created: APP_BOOTSTRAP_ADMIN_PHONE and APP_BOOTSTRAP_ADMIN_PASSWORD are not set.");
                    return;
                }
                BrokerUser rootAdmin = BrokerUser.builder()
                        .company(company)
                        .fullName(adminName.isBlank() ? "System Admin" : adminName.trim())
                        .phoneNumber(adminPhone.trim())
                        .role("ADMIN")
                        .pinOrPassword(passwordHashService.hash(adminPassword.trim()))
                        .active(true)
                        .localOnlyMode(false)
                        .createdAt(LocalDateTime.now())
                        .build();
                brokerRepo.save(rootAdmin);
                log.info("Bootstrap ADMIN account created for configured phone number.");
            }
        };
    }
}
