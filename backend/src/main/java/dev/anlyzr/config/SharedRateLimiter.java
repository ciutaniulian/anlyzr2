package dev.anlyzr.config;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.HexFormat;

/** A per-key token bucket serialized by a database row lock across backend tasks. */
@Component
public class SharedRateLimiter {
    private static final double WINDOW_SECONDS = 60.0;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final Clock clock;

    public record Decision(boolean allowed, long retryAfterSeconds) {}

    @Autowired
    public SharedRateLimiter(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this(jdbc, manager, Clock.systemUTC());
    }

    SharedRateLimiter(JdbcTemplate jdbc, PlatformTransactionManager manager, Clock clock) {
        this.jdbc = jdbc;
        this.transactions = new TransactionTemplate(manager);
        this.transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    public Decision consume(String key, int capacity) {
        if (capacity <= 0) return new Decision(false, 60);
        String hash = hash(key);
        return transactions.execute(status -> {
            jdbc.queryForObject("SELECT id FROM shared_rate_locks WHERE id = ? FOR UPDATE",
                    Integer.class, Character.digit(hash.charAt(0), 16));
            Instant now = clock.instant();
            java.util.List<Bucket> existing = jdbc.query(
                    "SELECT tokens, updated_at FROM shared_rate_buckets WHERE bucket_key = ?",
                    (rs, row) -> new Bucket(rs.getDouble(1), rs.getTimestamp(2).toInstant()), hash);
            Bucket bucket;
            if (existing.isEmpty()) {
                jdbc.update("INSERT INTO shared_rate_buckets (bucket_key, tokens, updated_at) VALUES (?, ?, ?)",
                        hash, (double) capacity, Timestamp.from(now));
                bucket = new Bucket(capacity, now);
            } else {
                bucket = existing.get(0);
            }
            now = clock.instant();
            double elapsed = Math.max(0, now.toEpochMilli() - bucket.updatedAt().toEpochMilli()) / 1000.0;
            double tokens = Math.min(capacity, bucket.tokens() + elapsed * capacity / WINDOW_SECONDS);
            boolean allowed = tokens + 1e-9 >= 1.0;
            if (allowed) tokens -= 1.0;
            jdbc.update("UPDATE shared_rate_buckets SET tokens = ?, updated_at = ? WHERE bucket_key = ?",
                    tokens, Timestamp.from(now), hash);
            long retry = allowed ? 0 : Math.max(1, (long) Math.ceil((1.0 - tokens) * WINDOW_SECONDS / capacity));
            return new Decision(allowed, retry);
        });
    }

    @Scheduled(fixedDelay = 600_000, initialDelay = 600_000)
    public void pruneExpired() {
        transactions.executeWithoutResult(status -> {
            // Keep pruning outside requests, but serialize it with bucket writes.
            for (int id = 0; id < 16; id++) {
                jdbc.queryForObject("SELECT id FROM shared_rate_locks WHERE id = ? FOR UPDATE", Integer.class, id);
            }
            jdbc.update("DELETE FROM shared_rate_buckets WHERE updated_at < ?",
                    Timestamp.from(clock.instant().minusSeconds(600)));
        });
    }

    private static String hash(String key) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(key.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private record Bucket(double tokens, Instant updatedAt) {}
}
