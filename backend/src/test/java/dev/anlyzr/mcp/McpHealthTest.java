package dev.anlyzr.mcp;

import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class McpHealthTest {
    @Test
    void healthRequiresReadScopeAndVerifiesReadinessWithoutOpeningSession() {
        var sessions = mock(McpSessionManager.class);
        var tools = mock(McpToolRegistry.class);
        when(tools.getToolDefinitions()).thenReturn(List.of());
        var controller = new McpController(sessions, mock(McpAuditService.class), tools);
        var user = new AuthenticatedUser("user", "user@example.com", "founder");
        for (String authority : List.of("ROLE_FOUNDER", "SCOPE_mcp:read")) {
            var auth = new UsernamePasswordAuthenticationToken(user, null, List.of(new SimpleGrantedAuthority(authority)));
            assertThat(controller.health(user, auth)).containsEntry("status", "ready");
        }
        verify(sessions, times(2)).verifyReady();
        verifyNoMoreInteractions(sessions);
        var writeOnly = new UsernamePasswordAuthenticationToken(user, "token", List.of(new SimpleGrantedAuthority("SCOPE_mcp:write")));
        assertThatThrownBy(() -> controller.health(user, writeOnly))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> controller.health(null, null))
                .isInstanceOfSatisfying(ResponseStatusException.class, error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
    }

    @Test
    void readinessRequiresAllRelayTablesAndMapsStorageFailureTo503() {
        var dataSource = new DriverManagerDataSource("jdbc:h2:mem:mcp-health;DB_CLOSE_DELAY=-1", "sa", "");
        var jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE TABLE mcp_session_relay_lock (id INTEGER PRIMARY KEY)");
        jdbc.update("INSERT INTO mcp_session_relay_lock VALUES (1)");
        var relay = new McpSessionRelay(jdbc, new DataSourceTransactionManager(dataSource));
        var sessions = new McpSessionManager(relay, mock(McpProtocolHandler.class), mock(dev.anlyzr.domain.user.McpApiTokenRepository.class));
        try {
            assertThatThrownBy(sessions::verifyReady).isInstanceOfSatisfying(ResponseStatusException.class,
                    error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
            jdbc.execute("CREATE TABLE mcp_sessions (id VARCHAR PRIMARY KEY)");
            assertThatThrownBy(sessions::verifyReady).isInstanceOf(ResponseStatusException.class);
            jdbc.execute("CREATE TABLE mcp_relay_messages (id VARCHAR PRIMARY KEY)");
            sessions.verifyReady();
        } finally {
            sessions.shutdown();
            jdbc.execute("DROP ALL OBJECTS");
        }
    }
}
