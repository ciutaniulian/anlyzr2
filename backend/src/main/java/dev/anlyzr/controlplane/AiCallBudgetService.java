package dev.anlyzr.controlplane;

import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

/** Reserves every paid attempt durably, even when its caller later rolls back. */
@Service
public class AiCallBudgetService {
    private final JdbcTemplate jdbc;
    private final Environment environment;
    private final TransactionTemplate transactions;

    public AiCallBudgetService(JdbcTemplate jdbc, Environment environment, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.environment = environment;
        this.transactions = new TransactionTemplate(manager);
        this.transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public String tryAcquire(String provider, String model, int inputChars, int maxOutputTokens, int maxToolCalls) {
        return begin(provider, model, inputChars, maxOutputTokens, maxToolCalls);
    }

    public String tryAcquire() {
        return begin("openai-reply", "gpt-4o-mini", 5000, 350, 0);
    }

    public String begin(String provider, String model, int inputChars, int maxOutputTokens, int maxToolCalls) {
        if (inputChars < 0 || inputChars > 30_000 || maxOutputTokens < 1 || maxOutputTokens > 8192
                || maxToolCalls < 0 || maxToolCalls > 1 || model == null || model.length() > 200) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "AI request exceeds its bounded input/output/search allowance");
        }
        return transactions.execute(status -> {
            boolean paused = Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT paused FROM ai_call_budget WHERE id = 1 FOR UPDATE", Boolean.class));
            if (paused || environment.getProperty("anlyzr.board.limits.paused", Boolean.class, false)) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "All paid AI calls are paused");
            }
            int totalLimit = environment.getProperty("anlyzr.ai.max-calls", Integer.class, 0);
            int concurrentLimit = environment.getProperty("anlyzr.ai.max-concurrent-calls", Integer.class, 0);
            if (environment.matchesProfiles("aws-test") && (totalLimit <= 0 || concurrentLimit <= 0)) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Private deployment requires positive paid AI limits");
            }
            long total = jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_usage", Long.class);
            if (totalLimit > 0 && total >= totalLimit) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Global paid AI attempt budget exhausted");
            }
            // Calls time out within 120 seconds; a crashed process must not hold a slot forever.
            Instant now = Instant.now();
            long active = jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_usage WHERE status = 'started' AND started_at > ?",
                    Long.class, Timestamp.from(now.minusSeconds(180)));
            if (concurrentLimit > 0 && active >= concurrentLimit) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Paid AI concurrency limit reached");
            }
            String id = UUID.randomUUID().toString();
            jdbc.update("INSERT INTO ai_call_usage (id, provider, model, status, started_at) VALUES (?, ?, ?, 'started', ?)",
                    id, provider, model, Timestamp.from(now));
            return id;
        });
    }

    public void complete(String id, long inputTokens, long outputTokens, int toolCalls, boolean usageKnown) {
        if (inputTokens < 0 || outputTokens < 0 || toolCalls < 0) throw new IllegalArgumentException("Negative provider usage");
        transactions.executeWithoutResult(status -> jdbc.update(
                "UPDATE ai_call_usage SET status = 'completed', completed_at = ?, input_tokens = ?, output_tokens = ?, tool_calls = ?, usage_known = ? WHERE id = ? AND status = 'started'",
                Timestamp.from(Instant.now()), inputTokens, outputTokens, toolCalls, usageKnown, id));
    }

    public void fail(String id) {
        if (id == null) return;
        transactions.executeWithoutResult(status -> jdbc.update(
                "UPDATE ai_call_usage SET status = 'unknown', completed_at = ? WHERE id = ? AND status = 'started'",
                Timestamp.from(Instant.now()), id));
    }
}
