package dev.anlyzr.controlplane;

import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Prevents production runs from being queued when no worker can process them. */
@Component
public class BoardRunAvailability {
    private final Environment environment;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private org.springframework.jdbc.core.JdbcTemplate jdbc;

    public BoardRunAvailability(Environment environment) {
        this.environment = environment;
    }

    public boolean isPaused() {
        boolean paused = environment.getProperty("anlyzr.board.limits.paused", Boolean.class, false);
        if (jdbc != null && environment.matchesProfiles("aws-test")) {
            paused |= Boolean.TRUE.equals(jdbc.queryForObject("SELECT paused FROM ai_call_budget WHERE id = 1", Boolean.class));
        }
        return paused;
    }

    public void requireReady() {
        if (isPaused()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Autonomous validation runs are paused by administrator.");
        }
        if (!environment.matchesProfiles("prod", "production", "aws-test")) return;
        String provider = environment.getProperty("anlyzr.board.provider", "disabled");
        boolean workerEnabled = environment.getProperty("anlyzr.board.worker.enabled", Boolean.class, false);
        if (!workerEnabled) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Autonomous validation is unavailable until its worker is configured and enabled.");
        }
        if ("bedrock".equalsIgnoreCase(provider)) {
            return;
        }
        if ("openai".equalsIgnoreCase(provider)) {
            String apiKey = environment.getProperty("anlyzr.board.openai.api-key", "");
            if (!apiKey.isBlank()) {
                return;
            }
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Autonomous validation is unavailable until its provider and worker are configured.");
    }
}
