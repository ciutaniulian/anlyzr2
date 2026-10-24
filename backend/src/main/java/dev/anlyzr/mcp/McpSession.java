package dev.anlyzr.mcp;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

public class McpSession {
    private static final Logger log = LoggerFactory.getLogger(McpSession.class);

    private final String sessionId;
    private final String userId;
    private final Set<String> scopes;
    private final String tokenId;
    private final SseEmitter emitter;
    private final Instant createdAt;
    private volatile Instant lastHeartbeatAt;
    private final AtomicBoolean closed = new AtomicBoolean(false);

    public McpSession(String sessionId, String userId, SseEmitter emitter, Set<String> scopes, String tokenId) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.emitter = emitter;
        this.scopes = Set.copyOf(scopes);
        this.tokenId = tokenId;
        this.createdAt = Instant.now();
        this.lastHeartbeatAt = this.createdAt;
    }

    public String getSessionId() {
        return sessionId;
    }

    public String getUserId() {
        return userId;
    }

    public boolean hasScope(String scope) { return scopes.contains(scope); }
    public String getTokenId() { return tokenId; }

    public SseEmitter getEmitter() {
        return emitter;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getLastHeartbeatAt() {
        return lastHeartbeatAt;
    }

    public boolean isClosed() {
        return closed.get();
    }

    /**
     * Emits the initial endpoint event to tell the client where to post messages:
     * event: endpoint
     * data: /api/mcp/messages?sessionId=<sessionId>
     */
    public synchronized boolean sendEndpoint(String endpointUrl) {
        if (closed.get()) return false;
        try {
            emitter.send(SseEmitter.event()
                    .name("endpoint")
                    .data(endpointUrl));
            return true;
        } catch (Exception e) {
            log.warn("Failed to send endpoint event to session {}: {}", sessionId, e.getMessage());
            close();
            return false;
        }
    }

    /**
     * Sends a JSON-RPC message over the SSE stream:
     * event: message
     * data: <jsonData>
     */
    public synchronized boolean sendMessage(String jsonData) {
        if (closed.get()) return false;
        try {
            emitter.send(SseEmitter.event()
                    .name("message")
                    .data(jsonData));
            return true;
        } catch (Exception e) {
            log.warn("Failed to send SSE message to session {}: {}", sessionId, e.getMessage());
            close();
            return false;
        }
    }

    /**
     * Sends a 15s keep-alive heartbeat comment frame:
     * : keep-alive
     */
    public synchronized boolean sendHeartbeat() {
        if (closed.get()) return false;
        try {
            emitter.send(SseEmitter.event().comment("keep-alive"));
            this.lastHeartbeatAt = Instant.now();
            return true;
        } catch (Exception e) {
            log.debug("Heartbeat failed for session {}, closing: {}", sessionId, e.getMessage());
            close();
            return false;
        }
    }

    public void close() {
        if (closed.compareAndSet(false, true)) {
            try {
                emitter.complete();
            } catch (Exception ignored) {
            }
        }
    }
}
