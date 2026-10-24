package dev.anlyzr.mcp;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
public class McpProtocolHandler {
    private static final Logger log = LoggerFactory.getLogger(McpProtocolHandler.class);
    private static final int MAX_BATCH_SIZE = 32;

    private final McpToolRegistry toolRegistry;
    private final ObjectMapper objectMapper;
    private final McpAuditService audit;

    public McpProtocolHandler(McpToolRegistry toolRegistry, ObjectMapper objectMapper, McpAuditService audit) {
        this.toolRegistry = toolRegistry;
        this.objectMapper = objectMapper;
        this.audit = audit;
    }

    public void processMessage(McpSession session, String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            sendError(session, null, -32600, "Invalid Request: empty body");
            return;
        }

        try {
            JsonNode root = objectMapper.readTree(rawJson);
            if (root.isArray()) {
                if (root.isEmpty() || root.size() > MAX_BATCH_SIZE) {
                    sendError(session, null, -32600, "Invalid Request: batch size must be between 1 and 32");
                    return;
                }
                for (JsonNode item : root) {
                    processSingleNode(session, item);
                }
            } else if (root.isObject()) {
                processSingleNode(session, root);
            } else {
                sendError(session, null, -32600, "Invalid Request: JSON-RPC request must be object or array");
            }
        } catch (JsonProcessingException e) {
            log.warn("JSON-RPC parse error: {}", e.getMessage());
            sendError(session, null, -32700, "Parse error");
        } catch (Exception e) {
            log.error("Unexpected error in JSON-RPC handling: {}", e.getMessage(), e);
            sendError(session, null, -32603, "Internal error");
        }
    }

    private void processSingleNode(McpSession session, JsonNode requestNode) {
        JsonNode idNode = requestNode.get("id");
        Object id = null;
        if (idNode != null && !idNode.isNull()) {
            id = idNode.isNumber() ? idNode.asLong() : idNode.asText();
        }

        JsonNode jsonrpcNode = requestNode.get("jsonrpc");
        if (jsonrpcNode == null || !"2.0".equals(jsonrpcNode.asText())) {
            sendError(session, id, -32600, "Invalid Request: missing or invalid 'jsonrpc' version, must be '2.0'");
            return;
        }

        JsonNode methodNode = requestNode.get("method");
        if (methodNode == null || !methodNode.isTextual()) {
            sendError(session, id, -32600, "Invalid Request: 'method' must be a string");
            return;
        }

        String method = methodNode.asText();
        JsonNode params = requestNode.get("params");

        // Handle notifications (no id)
        if (id == null) {
            handleNotification(session, method, params);
            return;
        }

        try {
            switch (method) {
                case "initialize" -> handleInitialize(session, id, params);
                case "ping" -> handlePing(session, id);
                case "tools/list" -> handleToolsList(session, id, params);
                case "tools/call" -> handleToolsCall(session, id, params);
                default -> sendError(session, id, -32601, "Method not found: " + method);
            }
        } catch (McpInvalidParamsException e) {
            sendError(session, id, -32602, "Invalid params: " + e.getMessage());
        } catch (Exception e) {
            log.error("Error executing method {}: {}", method, e.getMessage(), e);
            sendError(session, id, -32603, "Internal error");
        }
    }

    private void handleNotification(McpSession session, String method, JsonNode params) {
        if ("notifications/initialized".equals(method)) {
            log.info("Client session {} acknowledged initialization.", session.getSessionId());
            return;
        }
        log.debug("Received unhandled notification '{}' on session {}", method, session.getSessionId());
    }

    private void handleInitialize(McpSession session, Object id, JsonNode params) throws Exception {
        Map<String, Object> result = Map.of(
                "protocolVersion", "2024-11-05",
                "capabilities", Map.of(
                        "tools", Map.of("listChanged", false)
                ),
                "serverInfo", Map.of(
                        "name", "anlyzr-cloud-relay",
                        "version", "1.0.0"
                )
        );
        sendResult(session, id, result);
    }

    private void handlePing(McpSession session, Object id) throws Exception {
        sendResult(session, id, Map.of());
    }

    private void handleToolsList(McpSession session, Object id, JsonNode params) throws Exception {
        Map<String, Object> result = Map.of(
                "tools", toolRegistry.getToolDefinitions()
        );
        sendResult(session, id, result);
    }

    private void handleToolsCall(McpSession session, Object id, JsonNode params) throws Exception {
        if (params == null || !params.has("name")) {
            sendError(session, id, -32602, "Invalid params: 'name' is required for tools/call");
            return;
        }
        String toolName = params.get("name").asText();
        JsonNode arguments = params.has("arguments") ? params.get("arguments") : objectMapper.createObjectNode();

        audit.toolAttempted(session, toolName);
        Map<String, Object> toolResult = toolRegistry.executeTool(session.getUserId(), session, toolName, arguments);
        sendResult(session, id, toolResult);
    }

    private void sendResult(McpSession session, Object id, Object result) throws Exception {
        ObjectNode response = objectMapper.createObjectNode();
        response.put("jsonrpc", "2.0");
        if (id instanceof Number n) {
            response.put("id", n.longValue());
        } else if (id != null) {
            response.put("id", String.valueOf(id));
        } else {
            response.putNull("id");
        }
        response.set("result", objectMapper.valueToTree(result));

        session.sendMessage(objectMapper.writeValueAsString(response));
    }

    private void sendError(McpSession session, Object id, int code, String message) {
        try {
            ObjectNode response = objectMapper.createObjectNode();
            response.put("jsonrpc", "2.0");
            if (id instanceof Number n) {
                response.put("id", n.longValue());
            } else if (id != null) {
                response.put("id", String.valueOf(id));
            } else {
                response.putNull("id");
            }
            ObjectNode error = response.putObject("error");
            error.put("code", code);
            error.put("message", message);

            session.sendMessage(objectMapper.writeValueAsString(response));
        } catch (Exception e) {
            log.error("Failed to send error response over SSE: {}", e.getMessage());
        }
    }
}
