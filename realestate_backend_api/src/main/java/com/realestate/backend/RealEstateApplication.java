package com.realestate.backend;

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
public class RealEstateApplication {

    public static void main(String[] args) {
        SpringApplication.run(RealEstateApplication.class, args);
    }

    @Bean
    CommandLineRunner seedRootAdmin(
            CompanyRepository companyRepo,
            BrokerUserRepository brokerRepo,
            PasswordHashService passwordHashService
    ) {
        return args -> {
            if (companyRepo.count() == 0) {
                Company company = Company.builder()
                        .companyName("RealEstate Pro Agency")
                        .reraRegistrationNumber("RERA-PENDING")
                        .createdAt(LocalDateTime.now())
                        .build();
                companyRepo.save(company);

                // Clean Root Admin bootstrap account with PBKDF2-hashed password
                BrokerUser rootAdmin = BrokerUser.builder()
                        .company(company)
                        .fullName("System Admin")
                        .phoneNumber("9999999999")
                        .role("ADMIN")
                        .pinOrPassword(passwordHashService.hash("admin123"))
                        .active(true)
                        .localOnlyMode(false)
                        .createdAt(LocalDateTime.now())
                        .build();
                brokerRepo.save(rootAdmin);
            }
        };
    }
}
