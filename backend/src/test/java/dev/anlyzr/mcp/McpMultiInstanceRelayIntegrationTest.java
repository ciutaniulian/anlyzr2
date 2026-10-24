package dev.anlyzr.mcp;

import dev.anlyzr.domain.user.McpApiTokenRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("dev")
class McpMultiInstanceRelayIntegrationTest {
    @Autowired McpSessionRelay relay;
    @Autowired McpApiTokenRepository tokens;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;

    @Test
    void postOnSecondInstanceExecutesOnSseOwnerAndRejectsOtherIdentity() throws Exception {
        McpProtocolHandler ownerHandler = mock(McpProtocolHandler.class);
        McpProtocolHandler otherHandler = mock(McpProtocolHandler.class);
        McpSessionManager owner = new McpSessionManager(relay, ownerHandler, tokens);
        McpSessionRelay otherRelay = new McpSessionRelay(jdbc, transactionManager);
        McpSessionManager other = new McpSessionManager(otherRelay, otherHandler, tokens);
        String user = "relay-user-" + System.nanoTime();
        CountDownLatch delivered = new CountDownLatch(1);
        doAnswer(call -> {
            McpSession session = call.getArgument(0);
            assertThat(owner.getSession(session.getSessionId())).contains(session);
            delivered.countDown();
            return null;
        }).when(ownerHandler).processMessage(any(), eq("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}"));
        try {
            McpSession session = owner.createSession(user, new SseEmitter(), Set.of("mcp:read"), null);
            assertThat(other.getSession(session.getSessionId())).isEmpty();
            assertThatThrownBy(() -> other.routeMessage(session.getSessionId(), "wrong-user", null, "{}"))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
            assertThatThrownBy(() -> other.routeMessage(session.getSessionId(), user, "wrong-token", "{}"))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
            other.routeMessage(session.getSessionId(), user, null,
                    "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}");
            assertThat(delivered.await(5, TimeUnit.SECONDS)).isTrue();
            verifyNoInteractions(otherHandler);
            owner.removeSession(session.getSessionId());
            assertThatThrownBy(() -> other.routeMessage(session.getSessionId(), user, null, "{}"))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
        } finally {
            owner.shutdown();
            other.shutdown();
        }
    }

    @Test
    void sharedSessionAndCommandCapsApplyAcrossInstances() {
        String user = "relay-cap-" + System.nanoTime();
        String a = "mcp-ses-" + java.util.UUID.randomUUID();
        String b = "mcp-ses-" + java.util.UUID.randomUUID();
        String c = "mcp-ses-" + java.util.UUID.randomUUID();
        String d = "mcp-ses-" + java.util.UUID.randomUUID();
        McpSessionRelay otherRelay = new McpSessionRelay(jdbc, transactionManager);
        try {
            relay.register(a, "owner-one", user, null);
            otherRelay.register(b, "owner-two", user, null);
            relay.register(c, "owner-one", user, null);
            otherRelay.register(d, "owner-two", user, null);
            assertThatThrownBy(() -> relay.register("mcp-ses-" + java.util.UUID.randomUUID(), "owner-one", user, null))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
            // A full durable inbox rejects requests before returning 202, regardless of the receiving instance.
            for (int i = 0; i < 72; i++) relay.enqueue(a, user, null, "{}");
            assertThatThrownBy(() -> otherRelay.enqueue(b, user, null, "{}"))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
            relay.remove(a, "owner-one");
            otherRelay.enqueue(b, user, null, "{}");
        } finally {
            jdbc.update("DELETE FROM mcp_sessions WHERE user_id = ?", user);
        }
    }

    @Test
    void rateWindowIsSharedAcrossRelayInstances() {
        McpSessionRelay otherRelay = new McpSessionRelay(jdbc, transactionManager);
        String client = "test-client-" + System.nanoTime();
        assertThat(relay.incrementRate(client).count()).isEqualTo(1);
        assertThat(otherRelay.incrementRate(client).count()).isEqualTo(2);
    }
}
