package dev.anlyzr.api.project;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Operator-only reconciliation of stored system verdicts for V20 public CTA rows. */
@Service
public class LegacyVerdictReconciliation {
    private final JdbcTemplate jdbc;
    private final ProjectRepository projects;
    private final ProjectService projectService;
    private final TransactionTemplate transactions;

    public LegacyVerdictReconciliation(JdbcTemplate jdbc, ProjectRepository projects,
            ProjectService projectService, TransactionTemplate transactions) {
        this.jdbc = jdbc;
        this.projects = projects;
        this.projectService = projectService;
        this.transactions = transactions;
    }

    public List<String> candidateIds() {
        return jdbc.queryForList("SELECT DISTINCT project_id FROM legacy_evidence_audit "
                + "WHERE finding_type = 'legacy_public_cta' ORDER BY project_id", String.class);
    }

    /** Preview always rolls back. Apply requires the project timestamp observed in preview. */
    public Review review(String projectId, boolean apply, Instant expectedUpdatedAt) {
        if (apply && expectedUpdatedAt == null) throw new IllegalArgumentException("Apply requires expected-updated-at from preview");
        return transactions.execute(status -> {
            Project project = (apply ? projects.findByIdForUpdate(projectId) : projects.findById(projectId))
                    .orElseThrow(() -> new IllegalArgumentException("Project missing: " + projectId));
            List<String> evidenceIds = jdbc.queryForList("SELECT evidence_id FROM legacy_evidence_audit "
                    + "WHERE project_id = ? AND finding_type = 'legacy_public_cta' ORDER BY evidence_id",
                    String.class, projectId);
            if (evidenceIds.isEmpty()) throw new IllegalArgumentException("Project has no identified legacy public CTA evidence: " + projectId);
            Instant updatedAt = project.getUpdatedAt();
            if (apply && !Objects.equals(updatedAt, expectedUpdatedAt))
                throw new IllegalStateException("Project changed since preview: " + projectId);

            // V32 includes old reply sources even if their evidence was removed.
            long historicalReplies = jdbc.queryForObject("SELECT COUNT(*) FROM legacy_reply_review_queue "
                    + "WHERE project_id = ?", Long.class, projectId);
            long completedExperiments = jdbc.queryForObject("SELECT COUNT(*) FROM experiments "
                    + "WHERE project_id = ? AND status = 'complete'", Long.class, projectId);
            Verdict before = Verdict.of(project);
            projectService.evaluateAndApplyVerdict(project);
            Verdict after = Verdict.of(project);
            boolean changed = !before.equals(after);
            // The evaluator cannot establish provenance for old replies or a linked
            // experiment's inputs. Leave those cases for a human evidence review.
            boolean manualReview = historicalReplies > 0 || completedExperiments > 0
                    || (project.getUserDecision() != null && !project.getUserDecision().isBlank());
            if (apply && !manualReview && changed) projects.saveAndFlush(project);
            if (!apply || manualReview) status.setRollbackOnly();
            return new Review(projectId, evidenceIds, updatedAt, before, after, changed,
                    apply && !manualReview && changed, manualReview, historicalReplies, completedExperiments,
                    project.getUserDecision());
        });
    }

    public record Verdict(String decision, String recommendedDecision, int confidence, String health,
            String reason, String strongestSupport, String strongestContradiction,
            String biggestUnknown, String nextRecommendedAction) {
        static Verdict of(Project p) {
            return new Verdict(p.getDecision(), p.getRecommendedDecision(), p.getConfidence(), p.getHealth(),
                    p.getVerdictReason(), p.getStrongestSupport(), p.getStrongestContradiction(),
                    p.getBiggestUnknown(), p.getNextRecommendedAction());
        }
    }

    public record Review(String projectId, List<String> legacyCtaEvidenceIds, Instant updatedAt,
            Verdict before, Verdict after, boolean changed, boolean applied, boolean manualReview,
            long historicalReplyRows, long completedExperiments, String explicitUserDecision) {}
}
