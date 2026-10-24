package dev.anlyzr.api.swot;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.common.IdGenerator;
import jakarta.validation.constraints.*;
import jakarta.validation.Valid;
import org.springframework.validation.annotation.Validated;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@Validated
public class SwotService {
    public enum Category { strength, weakness, opportunity, threat }
    public record Draft(@NotNull Category category, @NotBlank @Size(max = 2000) String statement,
                        @Size(max = 36) String evidenceId) {}
    public record Entry(String id, Category category, String statement, String evidenceId,
                        String evidenceStatus, long version) {}
    private final JdbcTemplate jdbc;
    private final TeamAccessService access;
    private final OperationalAuditService audit;

    public SwotService(JdbcTemplate jdbc, TeamAccessService access, OperationalAuditService audit) {
        this.jdbc = jdbc;
        this.access = access;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<Entry> list(String actor, String project) {
        access.requireProject(actor, project, TeamPermission.PROJECT_READ);
        return jdbc.query("SELECT s.*, e.status AS evidence_status FROM project_swot s LEFT JOIN evidence e ON e.id=s.evidence_id AND e.project_id=s.project_id WHERE s.project_id=? ORDER BY s.id",
                (rs, row) -> new Entry(rs.getString("id"), Category.valueOf(rs.getString("category")),
                        rs.getString("statement"), rs.getString("evidence_id"), rs.getString("evidence_status"), rs.getLong("version")), project);
    }

    @Transactional
    public List<Entry> create(String actor, String project, @Valid Draft draft) {
        lock(actor, project);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM project_swot WHERE project_id=?", Integer.class, project) >= 200)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A project can contain at most 200 SWOT entries");
        checkEvidence(project, draft.evidenceId());
        String id = IdGenerator.newId();
        jdbc.update("INSERT INTO project_swot (id,project_id,category,statement,evidence_id) VALUES (?,?,?,?,?)",
                id, project, draft.category().name(), draft.statement().trim(), draft.evidenceId());
        audit.record(actor, project, "SWOT_CREATED", "SWOT", id, "SUCCEEDED");
        return list(actor, project);
    }

    @Transactional
    public List<Entry> update(String actor, String project, String id, @Min(0) long version, @Valid Draft draft) {
        lock(actor, project);
        checkEntry(project, id, version);
        checkEvidence(project, draft.evidenceId());
        jdbc.update("UPDATE project_swot SET category=?,statement=?,evidence_id=?,version=version+1 WHERE id=? AND project_id=?",
                draft.category().name(), draft.statement().trim(), draft.evidenceId(), id, project);
        audit.record(actor, project, "SWOT_UPDATED", "SWOT", id, "SUCCEEDED");
        return list(actor, project);
    }

    @Transactional
    public List<Entry> delete(String actor, String project, String id, @Min(0) long version) {
        lock(actor, project);
        checkEntry(project, id, version);
        jdbc.update("DELETE FROM project_swot WHERE id=? AND project_id=?", id, project);
        audit.record(actor, project, "SWOT_DELETED", "SWOT", id, "SUCCEEDED");
        return list(actor, project);
    }

    private void lock(String actor, String project) {
        access.requireProject(actor, project, TeamPermission.PROJECT_WRITE);
        jdbc.queryForList("SELECT id FROM projects WHERE id=? FOR UPDATE", String.class, project);
    }

    private void checkEntry(String project, String id, long version) {
        var versions = jdbc.queryForList("SELECT version FROM project_swot WHERE project_id=? AND id=?", Long.class, project, id);
        if (versions.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "SWOT entry not found");
        if (versions.get(0) != version) throw new ResponseStatusException(HttpStatus.CONFLICT, "SWOT changed; reload before saving or deleting");
    }

    private void checkEvidence(String project, String evidence) {
        if (evidence != null && jdbc.queryForObject("SELECT COUNT(*) FROM evidence WHERE id=? AND project_id=?", Integer.class, evidence, project) != 1)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose evidence belonging to this project");
    }
}
