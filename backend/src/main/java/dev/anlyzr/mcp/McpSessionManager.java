package dev.anlyzr.mcp;

import jakarta.annotation.PreDestroy;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ThreadPoolExecutor;

@Service
public class McpSessionManager {
    private static final Logger log = LoggerFactory.getLogger(McpSessionManager.class);
    private static final int MAX_ACTIVE_SESSIONS = 256;
    private static final int MAX_SESSIONS_PER_USER = 4;

    private final Map<String, McpSession> activeSessions = new ConcurrentHashMap<>();
    private final ScheduledExecutorService heartbeatScheduler;
    private final String ownerId = UUID.randomUUID().toString();
    private final McpSessionRelay relay;
    private final McpProtocolHandler protocol;
    private final McpApiTokenRepository tokens;
    private final ThreadPoolExecutor commands = new ThreadPoolExecutor(8, 8, 0L, TimeUnit.MILLISECONDS,
            new ArrayBlockingQueue<>(64), Thread.ofVirtual().name("mcp-command-", 0).factory(),
            new ThreadPoolExecutor.AbortPolicy());

    public McpSessionManager() {
        this(null, null, null);
    }

    @Autowired
    public McpSessionManager(McpSessionRelay relay, McpProtocolHandler protocol, McpApiTokenRepository tokens) {
        this.relay = relay;
        this.protocol = protocol;
        this.tokens = tokens;
        this.heartbeatScheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "mcp-heartbeat-thread");
            t.setDaemon(true);
            return t;
        });
        // 15s keep-alive heartbeat
        this.heartbeatScheduler.scheduleAtFixedRate(this::pollRelay, 1, 1, TimeUnit.SECONDS);
        this.heartbeatScheduler.scheduleAtFixedRate(this::broadcastHeartbeats, 15, 15, TimeUnit.SECONDS);
    }

    public synchronized McpSession createSession(String userId, SseEmitter emitter, Set<String> scopes, String tokenId) {
        if (activeSessions.size() >= MAX_ACTIVE_SESSIONS || activeSessions.values().stream()
                .filter(session -> userId.equals(session.getUserId())).count() >= MAX_SESSIONS_PER_USER) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "MCP session capacity reached");
        }
        String sessionId = "mcp-ses-" + UUID.randomUUID();
        McpSession session = new McpSession(sessionId, userId, emitter, scopes, tokenId);

        if (relay != null) relay.register(sessionId, ownerId, userId, tokenId);

        emitter.onCompletion(() -> {
            log.debug("SSE connection completed for session {}", sessionId);
            removeSession(sessionId);
        });
        emitter.onTimeout(() -> {
            log.debug("SSE connection timed out for session {}", sessionId);
            removeSession(sessionId);
        });
        emitter.onError(e -> {
            log.debug("SSE connection error for session {}: {}", sessionId, e.getMessage());
            removeSession(sessionId);
        });

        activeSessions.put(sessionId, session);

        // Immediately emit initial endpoint event
        if (!session.sendEndpoint("/api/mcp/messages?sessionId=" + sessionId)) {
            activeSessions.remove(sessionId);
            if (relay != null) relay.remove(sessionId, ownerId);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MCP stream could not be opened");
        }
        log.info("Initialized Cloud MCP SSE session {} for user {}", sessionId, userId);
        return session;
    }

    public Optional<McpSession> getSession(String sessionId) {
        if (sessionId == null) return Optional.empty();
        return Optional.ofNullable(activeSessions.get(sessionId));
    }

    public void verifyReady() {
        if (relay == null || protocol == null || commands.isShutdown() || heartbeatScheduler.isShutdown()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MCP relay unavailable");
        }
        try {
            relay.verifyReady();
        } catch (org.springframework.dao.DataAccessException error) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MCP relay storage unavailable");
        }
    }

    public void removeSession(String sessionId) {
        if (sessionId == null) return;
        McpSession removed = activeSessions.remove(sessionId);
        if (removed != null) {
            removed.close();
            if (relay != null) relay.remove(sessionId, ownerId);
            log.info("Terminated Cloud MCP session {}", sessionId);
        }
    }

    public int getActiveSessionCount() {
        return activeSessions.size();
    }

    public void closeAllSessions() {
        for (String id : Set.copyOf(activeSessions.keySet())) removeSession(id);
    }

    public void broadcastHeartbeats() {
        for (Map.Entry<String, McpSession> entry : activeSessions.entrySet()) {
            McpSession session = entry.getValue();
            if (!session.sendHeartbeat()) {
                removeSession(entry.getKey());
            }
        }
    }

    public void routeMessage(String sessionId, String userId, String tokenId, String body) {
        if (relay == null) {
            McpSession local = getSession(sessionId).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found or connection terminated"));
            if (!local.getUserId().equals(userId) || !java.util.Objects.equals(local.getTokenId(), tokenId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Session credential mismatch");
            }
            commands.execute(() -> protocol.processMessage(local, body));
            return;
        }
        relay.enqueue(sessionId, userId, tokenId, body);
    }

    private void pollRelay() {
        if (relay == null) return;
        try {
            if (activeSessions.isEmpty()) {
                return;
            }
            for (McpSession session : activeSessions.values()) {
                if (session.isClosed() || !tokenValid(session)) {
                    removeSession(session.getSessionId());
                } else {
                    relay.renew(session.getSessionId(), ownerId);
                }
            }
            if (activeSessions.isEmpty()) {
                return;
            }
            int free = 72 - commands.getActiveCount() - commands.getQueue().size();
            if (free <= 0) return;
            for (McpSessionRelay.Command command : relay.claim(ownerId, Math.min(free, 8))) {
                McpSession session = activeSessions.get(command.sessionId());
                if (session == null || session.isClosed() || !tokenValid(session)) {
                    relay.complete(command.id());
                    continue;
                }
                commands.execute(() -> {
                    try {
                        if (tokenValid(session) && !session.isClosed()) protocol.processMessage(session, command.body());
                    } finally {
                        relay.complete(command.id());
                    }
                });
            }
        } catch (Exception e) {
            log.error("MCP relay poll failed", e);
        }
    }

    private boolean tokenValid(McpSession session) {
        if (session.getTokenId() == null) return true;
        return tokens.findById(session.getTokenId()).filter(token ->
                token.getRevokedAt() == null && token.getExpiresAt().isAfter(java.time.Instant.now()) &&
                token.getUserId().equals(session.getUserId())).isPresent();
    }

    @PreDestroy
    public void shutdown() {
        heartbeatScheduler.shutdownNow();
        commands.shutdownNow();
        closeAllSessions();
    }
}
