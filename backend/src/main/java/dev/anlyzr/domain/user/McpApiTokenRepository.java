package dev.anlyzr.domain.user;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface McpApiTokenRepository extends JpaRepository<McpApiToken, String> {
    Optional<McpApiToken> findByTokenHash(String tokenHash);
    List<McpApiToken> findByUserIdOrderByCreatedAtDesc(String userId);
    Optional<McpApiToken> findByIdAndUserId(String id, String userId);
}
