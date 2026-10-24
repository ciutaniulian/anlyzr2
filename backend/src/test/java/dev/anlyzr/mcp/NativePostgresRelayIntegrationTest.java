package dev.anlyzr.mcp;

import dev.anlyzr.config.SharedRateLimiter;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;

/** Opt-in real PostgreSQL test for hosts without a Docker daemon. */
@EnabledIfEnvironmentVariable(named = "ANLYZR_TEST_POSTGRES_URL", matches = "jdbc:postgresql:.*")
@SpringBootTest
@ActiveProfiles("dev")
class NativePostgresRelayIntegrationTest {
    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("ANLYZR_TEST_POSTGRES_URL"));
        registry.add("spring.datasource.username", () -> System.getenv().getOrDefault("ANLYZR_TEST_POSTGRES_USER", "anlyzr"));
        registry.add("spring.datasource.password", () -> System.getenv().getOrDefault("ANLYZR_TEST_POSTGRES_PASSWORD", "anlyzr"));
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("spring.h2.console.enabled", () -> false);
        registry.add("anlyzr.board.worker.enabled", () -> false);
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactions;
    @Autowired McpApiTokenRepository tokens;

    @Test
    void twoOwnersRouteThroughPostgresAndSharePublicRateCapacity() throws Exception {
        McpSessionRelay ownerRelay = new McpSessionRelay(jdbc, transactions);
        McpSessionRelay receiverRelay = new McpSessionRelay(jdbc, transactions);
        McpProtocolHandler handler = mock(McpProtocolHandler.class);
        CountDownLatch received = new CountDownLatch(1);
        doAnswer(call -> { received.countDown(); return null; }).when(handler).processMessage(any(), eq("{}"));
        McpSessionManager owner = new McpSessionManager(ownerRelay, handler, tokens);
        McpSessionManager receiver = new McpSessionManager(receiverRelay, mock(McpProtocolHandler.class), tokens);
        try {
            McpSession session = owner.createSession("native-postgres-user", new SseEmitter(), Set.of("mcp:read"), null);
            receiver.routeMessage(session.getSessionId(), "native-postgres-user", null, "{}");
            assertThat(received.await(5, TimeUnit.SECONDS)).isTrue();
        } finally {
            owner.shutdown();
            receiver.shutdown();
        }

        SharedRateLimiter first = new SharedRateLimiter(jdbc, transactions);
        SharedRateLimiter second = new SharedRateLimiter(jdbc, transactions);
        String bucket = "native-postgres-" + UUID.randomUUID();
        assertThat(first.consume(bucket, 1).allowed()).isTrue();
        assertThat(second.consume(bucket, 1).allowed()).isFalse();
    }
}
