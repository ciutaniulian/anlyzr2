package dev.anlyzr.mcp;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

/** PostgreSQL-backed directory and bounded inbox. The SSE stream itself stays on its owner. */
@Service
public class McpSessionRelay {
    private static final int MAX_SESSIONS = 256;
    private static final int MAX_USER_SESSIONS = 4;
    private static final int MAX_COMMANDS = 72; // 8 executing plus 64 waiting
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    public record Command(String id, String sessionId, String body) {}
    public record RateWindow(long startedAtMillis, int count) {}

    public McpSessionRelay(JdbcTemplate jdbc, org.springframework.transaction.PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.transactions = new TransactionTemplate(manager);
    }

    public void verifyReady() {
        if (!Integer.valueOf(1).equals(jdbc.queryForObject(
                "SELECT l.id FROM mcp_session_relay_lock l " +
                        "LEFT JOIN mcp_sessions s ON 1 = 0 LEFT JOIN mcp_relay_messages m ON 1 = 0 WHERE l.id = 1", Integer.class))) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "MCP relay storage unavailable");
        }
    }

    public void register(String sessionId, String ownerId, String userId, String tokenId) {
        transactions.executeWithoutResult(status -> {
            lockAndPrune();
            Integer total = jdbc.queryForObject("SELECT COUNT(*) FROM mcp_sessions", Integer.class);
            Integer forUser = jdbc.queryForObject("SELECT COUNT(*) FROM mcp_sessions WHERE user_id = ?", Integer.class, userId);
            if (total >= MAX_SESSIONS || forUser >= MAX_USER_SESSIONS) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "MCP session capacity reached");
            }
            jdbc.update("INSERT INTO mcp_sessions (id, owner_id, user_id, token_id, expires_at) VALUES (?, ?, ?, ?, ?)",
                    sessionId, ownerId, userId, tokenId, Timestamp.from(Instant.now().plusSeconds(35)));
        });
    }

    public void renew(String sessionId, String ownerId) {
        jdbc.update("UPDATE mcp_sessions SET expires_at = ? WHERE id = ? AND owner_id = ?",
                Timestamp.from(Instant.now().plusSeconds(35)), sessionId, ownerId);
    }

    public void remove(String sessionId, String ownerId) {
        jdbc.update("DELETE FROM mcp_sessions WHERE id = ? AND owner_id = ?", sessionId, ownerId);
    }

    public void enqueue(String sessionId, String userId, String tokenId, String body) {
        transactions.executeWithoutResult(status -> {
            lockAndPrune();
            List<String[]> sessions = jdbc.query("SELECT user_id, token_id FROM mcp_sessions WHERE id = ? AND expires_at > ?",
                    (rs, row) -> new String[] { rs.getString(1), rs.getString(2) },
                    sessionId, Timestamp.from(Instant.now()));
            if (sessions.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Session not found or connection terminated");
            }
            if (!sessions.get(0)[0].equals(userId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Session belongs to another user");
            }
            if (!Objects.equals(sessions.get(0)[1], tokenId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Session credential mismatch");
            }
            Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM mcp_relay_messages", Integer.class);
            if (count >= MAX_COMMANDS) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "MCP command capacity reached");
            }
            jdbc.update("INSERT INTO mcp_relay_messages (id, session_id, body, created_at) VALUES (?, ?, ?, ?)",
                    java.util.UUID.randomUUID().toString(), sessionId, body, Timestamp.from(Instant.now()));
        });
    }

    public List<Command> claim(String ownerId, int max) {
        return transactions.execute(status -> {
            lockAndPrune();
            List<Command> queued = jdbc.query("SELECT m.id, m.session_id, m.body FROM mcp_relay_messages m " +
                            "JOIN mcp_sessions s ON s.id = m.session_id " +
                            "WHERE s.owner_id = ? AND m.state = 'pending' ORDER BY m.created_at, m.id LIMIT ?",
                    (rs, row) -> new Command(rs.getString(1), rs.getString(2), rs.getString(3)), ownerId, max);
            for (Command command : queued) {
                jdbc.update("UPDATE mcp_relay_messages SET state = 'processing' WHERE id = ?", command.id());
            }
            return queued;
        });
    }

    public void complete(String id) {
        jdbc.update("DELETE FROM mcp_relay_messages WHERE id = ?", id);
    }

    public RateWindow incrementRate(String ip) {
        String hash;
        try {
            hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(ip.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
        return transactions.execute(status -> {
            lockAndPrune();
            Instant now = Instant.now();
            List<RateWindow> previous = jdbc.query("SELECT window_start, request_count FROM mcp_rate_windows WHERE ip_hash = ?",
                    (rs, row) -> new RateWindow(rs.getTimestamp(1).getTime(), rs.getInt(2)), hash);
            if (previous.isEmpty()) {
                jdbc.update("INSERT INTO mcp_rate_windows (ip_hash, window_start, request_count) VALUES (?, ?, 1)",
                        hash, Timestamp.from(now));
                return new RateWindow(now.toEpochMilli(), 1);
            }
            RateWindow old = previous.get(0);
            if (now.toEpochMilli() - old.startedAtMillis() >= 60_000) {
                jdbc.update("UPDATE mcp_rate_windows SET window_start = ?, request_count = 1 WHERE ip_hash = ?",
                        Timestamp.from(now), hash);
                return new RateWindow(now.toEpochMilli(), 1);
            }
            jdbc.update("UPDATE mcp_rate_windows SET request_count = request_count + 1 WHERE ip_hash = ?", hash);
            return new RateWindow(old.startedAtMillis(), old.count() + 1);
        });
    }

    private void lockAndPrune() {
        jdbc.queryForObject("SELECT id FROM mcp_session_relay_lock WHERE id = 1 FOR UPDATE", Integer.class);
        jdbc.update("DELETE FROM mcp_sessions WHERE expires_at < ?", Timestamp.from(Instant.now()));
        jdbc.update("DELETE FROM mcp_rate_windows WHERE window_start < ?",
                Timestamp.from(Instant.now().minusSeconds(120)));
        jdbc.update("DELETE FROM mcp_relay_messages WHERE state IN ('pending', 'processing') AND created_at < ?",
                Timestamp.from(Instant.now().minusSeconds(120)));
    }
}
