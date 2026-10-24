package dev.anlyzr.mcp;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.ArrayList;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class McpSessionCapacityTest {
    @Test
    void limitsSessionsPerUserAndReleasesCapacityWhenClosed() {
        McpSessionManager manager = new McpSessionManager();
        try {
            var sessions = new ArrayList<McpSession>();
            for (int i = 0; i < 4; i++) {
                sessions.add(manager.createSession("user-1", new SseEmitter(), Set.of("mcp:read"), "token-1"));
            }

            assertThatThrownBy(() -> manager.createSession("user-1", new SseEmitter(),
                    Set.of("mcp:read"), "token-1"))
                    .isInstanceOfSatisfying(ResponseStatusException.class,
                            error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
            assertThat(manager.getActiveSessionCount()).isEqualTo(4);

            manager.removeSession(sessions.get(0).getSessionId());
            manager.createSession("user-1", new SseEmitter(), Set.of("mcp:read"), "token-1");
            assertThat(manager.getActiveSessionCount()).isEqualTo(4);
        } finally {
            manager.shutdown();
        }
    }
}
