package dev.anlyzr.mcp;

import dev.anlyzr.api.auth.McpApiTokenService;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;

@SpringBootTest
@ActiveProfiles("dev")
class McpAuditAtomicityTest {
    @Autowired McpApiTokenService tokens;
    @Autowired McpApiTokenRepository tokenRepository;
    @Autowired UserRepository users;
    @SpyBean McpAuditService audit;

    @Test
    void failedAuditWriteRollsBackTokenIssuance() {
        User user = new User();
        user.setName("Audit test");
        user.setEmail("mcp.audit." + System.nanoTime() + "@example.test");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = users.saveAndFlush(user);
        String userId = user.getId();
        doThrow(new IllegalStateException("Audit unavailable"))
                .when(audit).tokenIssued(eq(userId), anyString());

        assertThatThrownBy(() -> tokens.issue(userId, "Connection", null, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Audit unavailable");
        assertThat(tokenRepository.findByUserIdOrderByCreatedAtDesc(userId)).isEmpty();
    }
}
