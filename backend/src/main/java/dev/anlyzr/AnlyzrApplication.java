package dev.anlyzr;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.domain.EntityScan;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@EnableJpaRepositories(basePackages = "dev.anlyzr")
@EntityScan(basePackages = "dev.anlyzr")
public class AnlyzrApplication {
    public static void main(String[] args) {
        SpringApplication.run(AnlyzrApplication.class, args);
    }
}
