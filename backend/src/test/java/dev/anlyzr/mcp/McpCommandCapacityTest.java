package dev.anlyzr.mcp;

import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class McpCommandCapacityTest {
    @Test
    void propagatesRelayCapacityFailureAs429() {
        McpSessionManager sessions = mock(McpSessionManager.class);
        McpController controller = new McpController(sessions, mock(McpAuditService.class), mock(McpToolRegistry.class));
        AuthenticatedUser user = new AuthenticatedUser("user-1", "user@example.com", "founder");
        var authentication = new UsernamePasswordAuthenticationToken(user, null, List.of());
        doThrow(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "MCP command capacity reached"))
                .when(sessions).routeMessage("session-1", "user-1", null, "{}");
        assertThatThrownBy(() -> controller.postMessage(user, authentication, "session-1", "{}"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> org.assertj.core.api.Assertions.assertThat(error.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }
}
