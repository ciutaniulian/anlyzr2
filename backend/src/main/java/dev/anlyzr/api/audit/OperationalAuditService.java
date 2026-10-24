package dev.anlyzr.api.audit;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.UUID;

/** Records bounded identifiers and event codes, never credentials, request bodies, or provider payloads. */
@Service
public class OperationalAuditService {
    private final JdbcTemplate jdbc;

    public OperationalAuditService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void record(String userId, String projectId, String action,
                       String resourceType, String resourceId, String outcome) {
        if (action == null || !action.matches("[A-Z_]{1,100}")) {
            throw new IllegalArgumentException("Invalid audit action");
        }
        if (resourceType != null && !resourceType.matches("[A-Z_]{1,40}")) {
            throw new IllegalArgumentException("Invalid audit resource type");
        }
        if (outcome != null && !outcome.matches("[A-Z_]{1,20}")) {
            throw new IllegalArgumentException("Invalid audit outcome");
        }
        if (resourceId != null && (resourceId.length() > 100 || !resourceId.matches("[A-Za-z0-9_-]+"))) {
            throw new IllegalArgumentException("Invalid audit resource identifier");
        }
        jdbc.update("INSERT INTO audit_events (id, user_id, project_id, action, resource_type, resource_id, outcome) VALUES (?, ?, ?, ?, ?, ?, ?)",
                UUID.randomUUID().toString(), userId, projectId, action, resourceType, resourceId, outcome);
    }
}
