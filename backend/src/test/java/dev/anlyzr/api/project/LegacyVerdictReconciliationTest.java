package dev.anlyzr.api.project;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:legacy-verdict-reconciliation;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL"
})
@ActiveProfiles("dev")
class LegacyVerdictReconciliationTest {
    @Autowired LegacyVerdictReconciliation reconciliation;
    @Autowired ProjectRepository projects;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;

    @Test
    void previewRollsBackAndApplyReplacesStaleSystemTextOnlyOnce() {
        Project project = fixture(false);
        var preview = reconciliation.review(project.getId(), false, null);
        assertThat(preview.legacyCtaEvidenceIds()).hasSize(1);
        assertThat(preview.changed()).isTrue();
        assertThat(preview.applied()).isFalse();
        assertThat(preview.after().recommendedDecision()).isEqualTo("test_demand");
        assertThat(preview.after().strongestSupport()).contains("No measured buyer commitment");
        assertThat(projects.findById(project.getId()).orElseThrow().getStrongestSupport()).isEqualTo("Verified CTA proves demand");

        assertThatThrownBy(() -> reconciliation.review(project.getId(), true, Instant.EPOCH))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("changed since preview");
        var applied = reconciliation.review(project.getId(), true, preview.updatedAt());
        assertThat(applied.applied()).isTrue();
        assertThat(projects.findById(project.getId()).orElseThrow().getStrongestSupport())
                .contains("No measured buyer commitment");
        var second = reconciliation.review(project.getId(), true, projects.findById(project.getId()).orElseThrow().getUpdatedAt());
        assertThat(second.changed()).isFalse();
        assertThat(second.applied()).isFalse();
    }

    @Test
    void explicitUserDecisionRemainsUntouchedAndRequiresManualReview() {
        Project project = fixture(true);
        var preview = reconciliation.review(project.getId(), false, null);
        var review = reconciliation.review(project.getId(), true, preview.updatedAt());
        assertThat(review.manualReview()).isTrue();
        assertThat(review.applied()).isFalse();
        Project stored = projects.findById(project.getId()).orElseThrow();
        assertThat(stored.getUserDecision()).isEqualTo("pivot");
        assertThat(stored.getUserVerdictReason()).isEqualTo("Founder reviewed interviews");
        assertThat(stored.getStrongestSupport()).isEqualTo("Verified CTA proves demand");
    }

    @Test
    void completedExperimentRequiresManualEvidenceReviewBeforeApply() {
        Project project = fixture(false);
        jdbc.update("INSERT INTO experiments (id, project_id, type, status, hypothesis, method, audience, expected_outcome) "
                        + "VALUES (?, ?, 'landing_page', 'complete', 'Demand', 'CTA', 'Founders', 'Signup')",
                java.util.UUID.randomUUID().toString(), project.getId());
        var preview = reconciliation.review(project.getId(), false, null);
        var review = reconciliation.review(project.getId(), true, preview.updatedAt());
        assertThat(review.completedExperiments()).isEqualTo(1);
        assertThat(review.manualReview()).isTrue();
        assertThat(review.applied()).isFalse();
        assertThat(projects.findById(project.getId()).orElseThrow().getStrongestSupport()).isEqualTo("Verified CTA proves demand");
    }

    @Test
    void replySourceWithoutEvidenceStillRequiresManualReview() {
        Project project = fixture(false);
        jdbc.update("INSERT INTO sources (id, project_id, title, type, publisher, status) "
                        + "VALUES (?, ?, ?, 'outreach_reply', ?, 'verified')",
                java.util.UUID.randomUUID().toString(), project.getId(), "Old buyer reply", "Old campaign");
        var preview = reconciliation.review(project.getId(), false, null);
        var review = reconciliation.review(project.getId(), true, preview.updatedAt());
        assertThat(review.historicalReplyRows()).isEqualTo(1);
        assertThat(review.manualReview()).isTrue();
        assertThat(review.applied()).isFalse();
        assertThat(projects.findById(project.getId()).orElseThrow().getStrongestSupport())
                .isEqualTo("Verified CTA proves demand");
    }

    private Project fixture(boolean explicitDecision) {
        User owner = new User();
        owner.setName("Legacy reviewer");
        owner.setEmail(java.util.UUID.randomUUID() + "@example.test");
        owner.setPassword("test-password-hash");
        owner = users.saveAndFlush(owner);
        Project p = new Project();
        p.setUserId(owner.getId());
        p.setName("Legacy CTA project");
        p.setOriginalIdea("A project with old CTA claims");
        p.setTargetCustomer("Founders");
        p.setRecommendedDecision("build");
        p.setDecision(explicitDecision ? "pivot" : "build");
        p.setStrongestSupport("Verified CTA proves demand");
        p.setVerdictReason("CTA conversion proved demand");
        if (explicitDecision) {
            p.setUserDecision("pivot");
            p.setUserVerdictReason("Founder reviewed interviews");
        }
        p = projects.saveAndFlush(p);
        String id = p.getId();
        String sourceId = java.util.UUID.randomUUID().toString();
        String claimId = java.util.UUID.randomUUID().toString();
        String evidenceId = java.util.UUID.randomUUID().toString();
        jdbc.update("INSERT INTO sources (id, project_id, title, type, publisher, url, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
                sourceId, id, "Landing Page Conversion: Test", "analytics_event", "Public Landing Page (/v/test)", "/v/test", "user_supplied");
        jdbc.update("INSERT INTO claims (id, project_id, text, assumption_type, confidence, status) VALUES (?, ?, ?, ?, ?, ?)",
                claimId, id, "Organic/referral visitor converted on Test", "demand", 0, "user_supplied");
        jdbc.update("INSERT INTO evidence (id, project_id, claim_id, source_id, summary, status, strength, dimension, evidence_kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                evidenceId, id, claimId, sourceId, "Visitor completed Join on the published landing page.",
                "user_supplied", "weak", "demand", "assumption");
        return p;
    }
}
