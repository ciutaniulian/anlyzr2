package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class McpProtocolHandlerErrorTest {
    private final ObjectMapper json = new ObjectMapper();
    private final McpToolRegistry tools = mock(McpToolRegistry.class);
    private final McpSession session = mock(McpSession.class);
    private final McpAuditService audit = mock(McpAuditService.class);
    private final McpProtocolHandler handler = new McpProtocolHandler(tools, json, audit);
    private static final String CALL = "{\"jsonrpc\":\"2.0\",\"id\":7,\"method\":\"tools/call\",\"params\":{\"name\":\"anlyzr_inspect_project\",\"arguments\":{}}}";

    @Test
    void unexpectedBackendErrorsDoNotExposeInternalMessages() throws Exception {
        when(session.getUserId()).thenReturn("user-1");
        when(tools.executeTool(eq("user-1"), eq(session), eq("anlyzr_inspect_project"), any(JsonNode.class)))
                .thenThrow(new IllegalArgumentException("jdbc:postgresql://private-host/secret_db password=secret"));

        handler.processMessage(session, CALL);

        var response = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(session).sendMessage(response.capture());
        JsonNode body = json.readTree(response.getValue());
        assertThat(body.path("error").path("code").asInt()).isEqualTo(-32603);
        assertThat(body.path("error").path("message").asText()).isEqualTo("Internal error");
        assertThat(response.getValue()).doesNotContain("private-host", "secret_db", "password=secret");
    }

    @Test
    void knownArgumentErrorsRemainActionable() throws Exception {
        when(session.getUserId()).thenReturn("user-1");
        when(tools.executeTool(eq("user-1"), eq(session), eq("anlyzr_inspect_project"), any(JsonNode.class)))
                .thenThrow(new McpInvalidParamsException("Missing required parameter: projectId"));

        handler.processMessage(session, CALL);

        var response = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(session).sendMessage(response.capture());
        JsonNode body = json.readTree(response.getValue());
        assertThat(body.path("error").path("code").asInt()).isEqualTo(-32602);
        assertThat(body.path("error").path("message").asText()).contains("projectId");
    }

    @Test
    void parseErrorsDoNotEchoUntrustedPayload() throws Exception {
        handler.processMessage(session, "{not-json:private-secret}");

        var response = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(session).sendMessage(response.capture());
        JsonNode body = json.readTree(response.getValue());
        assertThat(body.path("error").path("code").asInt()).isEqualTo(-32700);
        assertThat(body.path("error").path("message").asText()).isEqualTo("Parse error");
        assertThat(response.getValue()).doesNotContain("private-secret");
    }

    @Test
    void auditFailurePreventsToolExecution() throws Exception {
        doThrow(new IllegalStateException("Audit database unavailable"))
                .when(audit).toolAttempted(eq(session), eq("anlyzr_inspect_project"));

        handler.processMessage(session, CALL);

        verifyNoInteractions(tools);
        var response = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(session).sendMessage(response.capture());
        JsonNode body = json.readTree(response.getValue());
        assertThat(body.path("error").path("code").asInt()).isEqualTo(-32603);
        assertThat(response.getValue()).doesNotContain("Audit database unavailable");
    }

    @Test
    void oversizedBatchCannotMultiplyToolWork() throws Exception {
        String oversized = "[" + java.util.stream.IntStream.range(0, 33)
                .mapToObj(ignored -> CALL).collect(java.util.stream.Collectors.joining(",")) + "]";

        handler.processMessage(session, oversized);

        verifyNoInteractions(tools, audit);
        var response = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(session).sendMessage(response.capture());
        JsonNode body = json.readTree(response.getValue());
        assertThat(body.path("error").path("code").asInt()).isEqualTo(-32600);
    }
}
