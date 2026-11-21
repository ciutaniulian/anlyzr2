package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.branch.Branch;
import dev.anlyzr.domain.branch.BranchRepository;
import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.EvidenceRepository;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PivotBranchIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private ProjectService projectService;
    @Autowired private BranchRepository branches;
    @Autowired private HypothesisRepository hypotheses;
    @Autowired private LandingPageRepository landingPages;
    @Autowired private ExperimentRepository experiments;
    @Autowired private EvidenceRepository evidenceRepository;
    @Autowired private JwtUtil jwt;

    private User createProFounder() {
        User u = new User();
        u.setName("Pivot Founder");
        u.setEmail("pivot-" + UUID.randomUUID() + "@anlyzr.dev");
        u.setPassword("hashed-pw");
        u = users.saveAndFlush(u);

        Subscription sub = new Subscription();
        sub.setUserId(u.getId());
        sub.setTier("pro");
        sub.setStripeStatus("active");
        sub.setCreditsTotal(100);
        sub.setCreditsRemaining(100);
        subscriptions.saveAndFlush(sub);
        return u;
    }

    @Test
    @DisplayName("POST /branches/{bId}/select preserves published landing pages, rejects rejected/archived branches, and updates hypotheses in DB")
    void selectBranchPreservesPublishedPagesAndRejectsRejectedOrArchivedBranches() throws Exception {
        User founder = createProFounder();
        String bearer = "Bearer " + jwt.generateToken(founder.getId(), founder.getEmail());

        ProjectDtos.BusinessProjectDto created = projectService.createProject(
                founder.getId(),
                new ProjectDtos.ProjectDraftReq("Cloud cost optimization for engineering teams", "Engineering Managers", "b2b_saas")
        );
        String projectId = created.id();

        // Create and publish a landing page with live visitor/signup counts
        LandingPage publishedPage = new LandingPage();
        publishedPage.setId("lp-pub-" + UUID.randomUUID().toString().substring(0, 28));
        publishedPage.setProjectId(projectId);
        publishedPage.setSlug("pub-" + UUID.randomUUID());
        publishedPage.setHypothesis("Original Hypothesis");
        publishedPage.setAudience("Engineering Managers");
        publishedPage.setHeadline("Published Original Headline");
        publishedPage.setSubheadline("Original Subheadline");
        publishedPage.setValueProposition("Original Value Prop");
        publishedPage.setState("published");
        publishedPage.setVisitorCount(240);
        publishedPage.setSignupCount(18);
        landingPages.saveAndFlush(publishedPage);

        // Create a candidate pivot branch via HTTP
        String branchResp = mvc.perform(post("/api/projects/" + projectId + "/branches")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "FinOps Platform Teams Wedge",
                                "reason", "Higher urgency around Kubernetes spend",
                                "assumptionsChanged", List.of("target_customer", "value_proposition"),
                                "changedTargetCustomer", "FinOps Directors at Series B SaaS",
                                "changedValueProposition", "Automated Kubernetes commitment rightsizing with 48-hour audit",
                                "unresolvedQuestion", "Will FinOps Directors commit to a 48-hour rightsizing audit?",
                                "intendedExperiment", "Landing page + 15-prospect outreach test"
                        ))))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();

        JsonNode afterCreate = json.readTree(branchResp);
        String branchId = afterCreate.path("branches").get(0).path("id").asText();

        // Mark branch as rejected and verify selectBranch and promoteBranch reject it with 400
        mvc.perform(patch("/api/projects/" + projectId + "/branches/" + branchId + "/status")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"rejected\"}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/projects/" + projectId + "/branches/" + branchId + "/select")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        // Mark branch as archived and verify selectBranch rejects it with 400
        mvc.perform(patch("/api/projects/" + projectId + "/branches/" + branchId + "/status")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"archived\"}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/projects/" + projectId + "/branches/" + branchId + "/select")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        // Restore branch status to testing, then activate via POST /select
        mvc.perform(patch("/api/projects/" + projectId + "/branches/" + branchId + "/status")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"testing\"}"))
                .andExpect(status().isOk());

        mvc.perform(post("/api/projects/" + projectId + "/branches/" + branchId + "/select")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.targetCustomer").value("FinOps Directors at Series B SaaS"))
                .andExpect(jsonPath("$.currentHypothesis.targetCustomer").value("FinOps Directors at Series B SaaS"));

        // Verify published landing page was NOT overwritten and a new draft landing page was created
        LandingPage reloadedPublished = landingPages.findById(publishedPage.getId()).orElseThrow();
        assertThat(reloadedPublished.getState()).isEqualTo("published");
        assertThat(reloadedPublished.getHeadline()).isEqualTo("Published Original Headline");
        assertThat(reloadedPublished.getVisitorCount()).isEqualTo(240);
        assertThat(reloadedPublished.getSignupCount()).isEqualTo(18);

        List<LandingPage> allPages = landingPages.findByProjectIdOrderByCreatedAtDesc(projectId);
        assertThat(allPages).hasSizeGreaterThanOrEqualTo(2);
        assertThat(allPages).anySatisfy(lp -> {
            assertThat(lp.getId()).isNotEqualTo(publishedPage.getId());
            assertThat(lp.getState()).isEqualTo("draft");
            assertThat(lp.getAudience()).isEqualTo("FinOps Directors at Series B SaaS");
        });

        // Verify exactly 1 current hypothesis and 1 riskiest hypothesis in DB after @Modifying queries
        List<Hypothesis> projectHyps = hypotheses.findByProjectIdOrderByCreatedAtAsc(projectId);
        assertThat(projectHyps.stream().filter(Hypothesis::isCurrent).count()).isEqualTo(1);
        assertThat(projectHyps.stream().filter(Hypothesis::isRiskiest).count()).isEqualTo(1);
    }

    @Test
    @DisplayName("POST /branches with activateImmediately=true and POST /branches/{bId}/promote execute end-to-end against H2")
    void createBranchActivateImmediatelyAndPromoteBranchEndToEnd() throws Exception {
        User founder = createProFounder();
        String bearer = "Bearer " + jwt.generateToken(founder.getId(), founder.getEmail());

        ProjectDtos.BusinessProjectDto created = projectService.createProject(
                founder.getId(),
                new ProjectDtos.ProjectDraftReq("Automated security compliance for healthcare", "Hospital IT", "b2b_saas")
        );
        String projectId = created.id();

        // 1. Create custom branch with activateImmediately=true
        String activeResp = mvc.perform(post("/api/projects/" + projectId + "/branches")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Outpatient Clinic HIPAA Wedge",
                                "reason", "Faster procurement than hospitals",
                                "assumptionsChanged", List.of("target_customer"),
                                "changedTargetCustomer", "Outpatient Clinic Directors",
                                "changedValueProposition", "HIPAA audit readiness in 7 days for outpatient clinics",
                                "unresolvedQuestion", "Will clinic directors sign a paid pilot?",
                                "intendedExperiment", "10 clinic director pilot calls",
                                "activateImmediately", true,
                                "pivotType", "narrower_icp"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetCustomer").value("Outpatient Clinic Directors"))
                .andReturn().getResponse().getContentAsString();

        JsonNode projectNode = json.readTree(activeResp);
        List<Branch> projectBranches = branches.findByProjectIdOrderByCreatedAtDesc(projectId);
        assertThat(projectBranches).anyMatch(b -> "baseline".equals(b.getStatus()));
        Branch activeBranch = projectBranches.stream()
                .filter(b -> "Outpatient Clinic HIPAA Wedge".equals(b.getName()))
                .findFirst().orElseThrow();
        assertThat(activeBranch.getStatus()).isEqualTo("active");

        // 2. Complete an experiment with non-synthetic evidence and promote the branch via POST /promote
        Evidence ev = new Evidence();
        ev.setProjectId(projectId);
        ev.setDimension("demand");
        ev.setStatus("verified");
        ev.setStrength("strong");
        ev.setEvidenceKind("committed_value");
        ev.setSummary("4 outpatient clinic directors signed paid pilot LOIs.");
        ev = evidenceRepository.saveAndFlush(ev);

        Experiment exp = new Experiment();
        exp.setProjectId(projectId);
        exp.setHypothesisId(projectNode.path("currentHypothesis").path("id").asText());
        exp.setType("pilot");
        exp.setStatus("complete");
        exp.setHypothesis("Clinic directors will sign paid pilot LOIs");
        exp.setMethod("10 clinic director calls");
        exp.setAudience("Outpatient Clinic Directors");
        exp.setExpectedOutcome("3 signed LOIs");
        exp.setActualOutcome("4 signed paid pilot LOIs out of 10 calls");
        exp.setEvidenceGenerated(List.of(ev.getId()));
        exp = experiments.saveAndFlush(exp);

        mvc.perform(post("/api/projects/" + projectId + "/branches/" + activeBranch.getId() + "/promote")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "experimentId", exp.getId(),
                                "evidenceId", ev.getId()
                        ))))
                .andExpect(status().isOk());

        Branch promoted = branches.findById(activeBranch.getId()).orElseThrow();
        assertThat(promoted.getStatus()).isEqualTo("promoted");
        assertThat(promoted.getSupportingExperimentId()).isEqualTo(exp.getId());
        assertThat(promoted.getSupportingEvidenceId()).isEqualTo(ev.getId());
    }
}
