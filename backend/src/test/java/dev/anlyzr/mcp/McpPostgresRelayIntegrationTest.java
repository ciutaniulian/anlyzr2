package dev.anlyzr.mcp;

import dev.anlyzr.domain.user.McpApiTokenRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class McpPostgresRelayIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("anlyzr").withUsername("anlyzr").withPassword("anlyzr");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactions;
    @Autowired McpApiTokenRepository tokens;

    @Test
    void routesAcrossTwoOwnersOnPostgres() throws Exception {
        McpSessionRelay ownerRelay = new McpSessionRelay(jdbc, transactions);
        McpSessionRelay receiverRelay = new McpSessionRelay(jdbc, transactions);
        McpProtocolHandler handler = mock(McpProtocolHandler.class);
        CountDownLatch received = new CountDownLatch(1);
        doAnswer(call -> { received.countDown(); return null; }).when(handler).processMessage(any(), eq("{}"));
        McpSessionManager owner = new McpSessionManager(ownerRelay, handler, tokens);
        McpSessionManager receiver = new McpSessionManager(receiverRelay, mock(McpProtocolHandler.class), tokens);
        try {
            McpSession session = owner.createSession("postgres-relay-user", new SseEmitter(), Set.of("mcp:read"), null);
            receiver.routeMessage(session.getSessionId(), "postgres-relay-user", null, "{}");
            assertThat(received.await(5, TimeUnit.SECONDS)).isTrue();
        } finally {
            owner.shutdown();
            receiver.shutdown();
        }
    }
}
