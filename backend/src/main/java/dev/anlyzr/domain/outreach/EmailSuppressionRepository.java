package dev.anlyzr.domain.outreach;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EmailSuppressionRepository extends JpaRepository<EmailSuppression, String> {
    Optional<EmailSuppression> findByEmail(String email);
    boolean existsByEmail(String email);
}
