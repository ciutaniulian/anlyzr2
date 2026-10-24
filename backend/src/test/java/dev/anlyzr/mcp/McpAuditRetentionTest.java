package dev.anlyzr.mcp;

import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("dev")
class McpAuditRetentionTest {
    @Autowired McpAuditService audit;
    @Autowired McpAuditEventRepository events;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;

    @Test
    void purgesExpiredEventsAndPreservesRecentEvents() {
        User user = new User();
        user.setName("Retention test");
        user.setEmail("mcp.retention." + System.nanoTime() + "@example.test");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = users.saveAndFlush(user);

        McpAuditEvent old = new McpAuditEvent();
        old.setUserId(user.getId());
        old.setEventType("SESSION_ATTEMPTED");
        old = events.saveAndFlush(old);
        McpAuditEvent recent = new McpAuditEvent();
        recent.setUserId(user.getId());
        recent.setEventType("TOKEN_ISSUED");
        recent = events.saveAndFlush(recent);

        jdbc.update("UPDATE mcp_audit_events SET created_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minus(91, ChronoUnit.DAYS)), old.getId());
        jdbc.update("UPDATE mcp_audit_events SET created_at = ? WHERE id = ?",
                Timestamp.from(Instant.now().minus(89, ChronoUnit.DAYS)), recent.getId());

        audit.purgeExpired();

        assertThat(events.existsById(old.getId())).isFalse();
        assertThat(events.existsById(recent.getId())).isTrue();
    }
}
