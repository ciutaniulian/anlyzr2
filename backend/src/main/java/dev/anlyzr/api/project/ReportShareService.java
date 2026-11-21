package dev.anlyzr.api.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.anlyzr.api.auth.PasswordResetTokenService;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.common.IdGenerator;
import dev.anlyzr.domain.project.ProjectRepository;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

@Service
public class ReportShareService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final TeamAccessService access;
    private final ProjectRepository projects;
    private final ProjectService projectService;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final OperationalAuditService audit;

    public ReportShareService(TeamAccessService access, ProjectRepository projects,
                              ProjectService projectService, JdbcTemplate jdbc, ObjectMapper json,
                              OperationalAuditService audit) {
        this.access = access;
        this.projects = projects;
        this.projectService = projectService;
        this.jdbc = jdbc;
        this.json = json;
        this.audit = audit;
    }

    public record CreatedShare(String token, Instant expiresAt) {}
    public record PublicReport(Instant expiresAt, JsonNode project) {}

    @Transactional
    public CreatedShare create(String actorId, String projectId) {
        requireOwnerAndLock(actorId, projectId);
        JsonNode project = json.valueToTree(projectService.getProject(actorId, projectId));
        ObjectNode snapshot = fields(project, "id", "name", "originalIdea", "targetCustomer", "confidence",
                "decision", "recommendedDecision", "userDecision", "updatedAt");
        snapshot.set("decisionProvenance", fields(project.path("decisionProvenance"), "verdictReason"));
        snapshot.set("validationRoute", fields(project.path("validationRoute"), "category"));
        snapshot.set("evidence", json.createArrayNode());
        project.path("evidence").forEach(item -> snapshot.withArray("evidence")
                .add(fields(item, "id", "summary", "status", "dimension", "capturedAt", "kind", "provenance")));
        snapshot.set("landingPages", json.createArrayNode());
        project.path("landingPages").forEach(item -> {
            String state = item.path("state").asText();
            boolean isPublicSlug = "published".equals(state) || "published_mock".equals(state);
            snapshot.withArray("landingPages").add(isPublicSlug
                    ? fields(item, "id", "headline", "visitorCount", "signupCount", "slug")
                    : fields(item, "id", "headline", "visitorCount", "signupCount"));
        });
        snapshot.set("replyInsights", json.createArrayNode());
        project.path("replyInsights").forEach(item -> snapshot.withArray("replyInsights").add(fields(item, "count")));
        snapshot.set("experiments", json.createArrayNode());
        project.path("experiments").forEach(item -> snapshot.withArray("experiments").add(fields(item, "status")));
        snapshot.set("autonomousRuns", json.createArrayNode());
        project.path("autonomousRuns").forEach(item -> {
            if ("completed".equals(item.path("status").asText())) {
                snapshot.withArray("autonomousRuns").add(fields(item, "id", "status", "summary",
                        "unresolvedRisk", "recommendedNextExperiment"));
            }
        });
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant expiresAt = Instant.now().plus(Duration.ofDays(7));
        jdbc.update("INSERT INTO report_shares (id, project_id, token_hash, snapshot_json, expires_at) VALUES (?, ?, ?, ?, ?)",
                IdGenerator.newId(), projectId, PasswordResetTokenService.hashToken(token), snapshot.toString(),
                Timestamp.from(expiresAt));
        audit.record(actorId, projectId, "REPORT_SHARED", "PROJECT", projectId, "SUCCEEDED");
        return new CreatedShare(token, expiresAt);
    }

    @Transactional
    public void revoke(String actorId, String projectId) {
        requireOwnerAndLock(actorId, projectId);
        jdbc.update("UPDATE report_shares SET revoked_at = ? WHERE project_id = ? AND revoked_at IS NULL",
                Timestamp.from(Instant.now()), projectId);
        audit.record(actorId, projectId, "REPORT_SHARES_REVOKED", "PROJECT", projectId, "SUCCEEDED");
    }

    @Transactional(readOnly = true)
    public PublicReport read(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw unavailable();
        return jdbc.query("SELECT s.expires_at, s.snapshot_json FROM report_shares s JOIN projects p ON p.id = s.project_id "
                        + "WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?",
                (row, index) -> new PublicReport(row.getTimestamp("expires_at").toInstant(),
                        readSnapshot(row.getString("snapshot_json"))),
                PasswordResetTokenService.hashToken(token), Timestamp.from(Instant.now()))
                .stream().findFirst().orElseThrow(ReportShareService::unavailable);
    }

    private void requireOwnerAndLock(String actorId, String projectId) {
        access.requireProjectOwner(actorId, projectId);
        projects.findByIdForUpdate(projectId).orElseThrow(ReportShareService::unavailable);
    }

    private ObjectNode fields(JsonNode source, String... names) {
        ObjectNode result = json.createObjectNode();
        for (String name : names) {
            JsonNode value = source.get(name);
            if (value != null && value.isValueNode()) result.set(name, value);
        }
        return result;
    }

    private JsonNode readSnapshot(String snapshot) {
        try {
            return json.readTree(snapshot);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Invalid saved report snapshot", e);
        }
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Report link unavailable");
    }
}
