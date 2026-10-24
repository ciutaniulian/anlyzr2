package dev.anlyzr.mcp;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/mcp")
public class McpController {
    private static final Logger log = LoggerFactory.getLogger(McpController.class);
    private static final int MAX_PAYLOAD_BYTES = 4 * 1024 * 1024; // 4MB
    private static final long SSE_TIMEOUT_MS = 30 * 60 * 1000L; // 30 minutes

    private final McpSessionManager sessionManager;
    private final McpAuditService audit;
    private final McpToolRegistry toolRegistry;

    public McpController(McpSessionManager sessionManager, McpAuditService audit, McpToolRegistry toolRegistry) {
        this.sessionManager = sessionManager;
        this.audit = audit;
        this.toolRegistry = toolRegistry;
    }

    @GetMapping({"/health", "/capabilities"})
    public java.util.Map<String, Object> health(
            @AuthenticationPrincipal AuthenticatedUser user, Authentication authentication) {
        requireReadScope(user, authentication);
        sessionManager.verifyReady();
        return java.util.Map.of(
                "status", "ready",
                "serverInfo", java.util.Map.of("name", "anlyzr-cloud-relay", "version", "1.0.0"),
                "protocolVersion", "2024-11-05",
                "transport", "sse",
                "capabilities", java.util.Map.of("tools", java.util.Map.of("listChanged", false)),
                "endpoints", java.util.Map.of("sse", "/api/mcp/sse", "messages", "/api/mcp/messages"),
                "tools", toolRegistry.getToolDefinitions(),
                "validationAvailable", toolRegistry.isValidationAvailable());
    }

    private java.util.Set<String> requireReadScope(AuthenticatedUser user, Authentication authentication) {
        if (user == null || authentication == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        boolean isUserSession = authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().startsWith("ROLE_"));
        java.util.Set<String> scopes = isUserSession ? java.util.Set.of("mcp:read", "mcp:write")
                : authentication.getAuthorities().stream().map(authority -> authority.getAuthority())
                    .filter(authority -> authority.startsWith("SCOPE_"))
                    .map(authority -> authority.substring(6)).collect(java.util.stream.Collectors.toSet());
        if (!scopes.contains("mcp:read")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "MCP read scope required");
        }
        return scopes;
    }

    /**
     * GET /api/mcp/sse
     * Establishes long-lived Server-Sent Events stream for downstream MCP messages.
     * Emits initial 'endpoint' event with session ID:
     * event: endpoint
     * data: /api/mcp/messages?sessionId=<sessionId>
     */
    @GetMapping(value = "/sse", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter connectSse(
            @AuthenticationPrincipal AuthenticatedUser user,
            Authentication authentication,
            HttpServletResponse response
    ) {
        java.util.Set<String> scopes = requireReadScope(user, authentication);

        // Set mandatory streaming headers
        response.setHeader(HttpHeaders.CONTENT_TYPE, "text/event-stream; charset=UTF-8");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache, no-transform");
        response.setHeader(HttpHeaders.CONNECTION, "keep-alive");
        response.setHeader("X-Accel-Buffering", "no");

        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        String tokenId = authentication.getCredentials() instanceof String id ? id : null;
        audit.sessionAttempted(user.userId(), tokenId);
        sessionManager.createSession(user.userId(), emitter, scopes,
                tokenId);
        return emitter;
    }

    /**
     * POST /api/mcp/messages?sessionId=<sessionId>
     * Ingests JSON-RPC 2.0 messages from client.
     * Validates session ownership and payload size.
     * Returns 202 Accepted immediately, executing command asynchronously and streaming response over SSE.
     */
    @PostMapping(value = "/messages", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> postMessage(
            @AuthenticationPrincipal AuthenticatedUser user,
            Authentication authentication,
            @RequestParam("sessionId") String sessionId,
            @RequestBody String body
    ) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        if (body != null && body.getBytes(StandardCharsets.UTF_8).length > MAX_PAYLOAD_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Payload exceeds 4MB limit");
        }

        String requestTokenId = authentication.getCredentials() instanceof String tokenId ? tokenId : null;
        sessionManager.routeMessage(sessionId, user.userId(), requestTokenId, body);

        return ResponseEntity.status(HttpStatus.ACCEPTED).body("Accepted");
    }

}
