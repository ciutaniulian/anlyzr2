package dev.anlyzr.api.project;

import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.domain.branch.BranchRepository;
import dev.anlyzr.domain.branch.Branch;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.metric.BusinessMetricRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.reply.ReplyInsightRepository;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.timeline.TimelineRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.List;
import java.util.Map;
import java.net.InetSocketAddress;
import com.sun.net.httpserver.HttpServer;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProjectServiceTest {

    @Mock private ProjectRepository projectRepository;
    @Mock private CustomDomainRepository customDomainRepository;
    @Mock private HypothesisRepository hypothesisRepository;
    @Mock private SourceRepository sourceRepository;
    @Mock private ClaimRepository claimRepository;
    @Mock private EvidenceRepository evidenceRepository;
    @Mock private HypothesisEvidenceLinkRepository linkRepository;
    @Mock private ExperimentRepository experimentRepository;
    @Mock private BranchRepository branchRepository;
    @Mock private LandingPageRepository landingPageRepository;
    @Mock private PublicCtaSubmissionRepository ctaSubmissionRepository;
    @Mock private ProspectRepository prospectRepository;
    @Mock private CampaignRepository campaignRepository;
    @Mock private OutreachMessageRepository outreachMessageRepository;
    @Mock private BusinessMetricRepository metricRepository;
    @Mock private TimelineRepository timelineRepository;
    @Mock private ReplyInsightRepository replyInsightRepository;
    @Mock private SubscriptionRepository subscriptionRepository;
    @Mock private dev.anlyzr.api.subscription.SubscriptionService subscriptionService;
    @Mock private dev.anlyzr.research.MarketResearchEngine marketResearchEngine;

    @InjectMocks
    private ProjectService projectService;

    private Project sampleProject;

    @BeforeEach
    void setUp() {
        sampleProject = new Project();
        sampleProject.setId("proj-123");
        sampleProject.setUserId("user-456");
        sampleProject.setName("Sample Project");
        sampleProject.setOriginalIdea("An AI platform for market validation.");
        sampleProject.setTargetCustomer("Founders");
        sampleProject.setStage("idea");
        sampleProject.setDecision("research_more");

        lenient().when(projectRepository.save(any(Project.class))).thenAnswer(i -> i.getArgument(0));
        lenient().when(projectRepository.findByIdForUpdate("proj-123")).thenReturn(Optional.of(sampleProject));
    }

    @Test
    void cannotDeleteProjectWhileCustomDomainActivationExists() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CustomDomain domain = new CustomDomain("proj-123", null, "validate.example.org");
        domain.setVerificationStatus("provisioning");
        when(customDomainRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(domain));

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> projectService.deleteProject("user-456", "proj-123"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Deactivate the HTTPS certificate and listener route");
        verify(projectRepository, never()).delete(any());
    }

    @Test
    void cannotDeleteProjectWhileCustomDomainIsVerified() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CustomDomain domain = new CustomDomain("proj-123", null, "validate.example.org");
        domain.setVerificationStatus("verified");
        when(customDomainRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(domain));

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> projectService.deleteProject("user-456", "proj-123"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Deactivate the HTTPS certificate and listener route");
        verify(projectRepository, never()).delete(any());
    }

    @Test
    void cannotDeleteProjectWhileCustomDomainEvidenceRemains() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CustomDomain domain = new CustomDomain("proj-123", null, "validate.example.org");
        domain.setVerificationStatus("failed");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:region:account:listener-rule/example");
        when(customDomainRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(domain));

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> projectService.deleteProject("user-456", "proj-123"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Deactivate the HTTPS certificate and listener route");
        verify(projectRepository, never()).delete(any());
    }

    @Test
    void canDeleteProjectAfterCustomDomainActivationIsRemoved() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CustomDomain domain = new CustomDomain("proj-123", null, "validate.example.org");
        domain.setVerificationStatus("pending_activation");
        when(customDomainRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(domain));

        projectService.deleteProject("user-456", "proj-123");

        verify(projectRepository).delete(sampleProject);
    }

    @Test
    void unspecifiedPivotDraftIsPausedWithoutAssumedConfidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CreateBranchReq req = new CreateBranchReq("Pivot direction to define", null,
                "Define an alternative buyer or offer before testing.", List.of(), null, null, null, null);

        projectService.createBranch("user-456", "proj-123", req);

        org.mockito.ArgumentCaptor<Branch> saved = org.mockito.ArgumentCaptor.forClass(Branch.class);
        verify(branchRepository).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo("paused");
        assertThat(saved.getValue().getConfidence()).isZero();
        assertThat(saved.getValue().getAssumptionsChanged()).isEmpty();
    }

    @Test
    void branchParentMustBelongToTheSameProject() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        CreateBranchReq req = new CreateBranchReq("New direction", "other-project-branch",
                "Different buyer", List.of("buyer"), "Operators", null, null, null);

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.createBranch("user-456", "proj-123", req))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Parent branch not found in project");
        verify(branchRepository, never()).save(any());
    }

    @Test
    void branchCanUseParentFromTheSameProject() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch parent = new Branch();
        parent.setId("parent-branch");
        parent.setProjectId("proj-123");
        when(branchRepository.findByIdAndProjectId("parent-branch", "proj-123")).thenReturn(Optional.of(parent));
        CreateBranchReq req = new CreateBranchReq("Buyer alternative", "parent-branch",
                "Test operators", List.of("buyer"), "Operators", null, null, null);

        projectService.createBranch("user-456", "proj-123", req);

        verify(branchRepository).save(argThat(branch -> "parent-branch".equals(branch.getParentBranchId())));
    }

    @Test
    void reviewedExperimentCannotCompleteWithoutRecordingItsEvidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Experiment experiment = new Experiment();
        experiment.setId("exp-review");
        experiment.setProjectId("proj-123");
        experiment.setStatus("needs_review");
        experiment.setActualOutcome("Five buyers expressed interest");
        when(experimentRepository.findByIdAndProjectId("exp-review", "proj-123"))
                .thenReturn(Optional.of(experiment));

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.updateExperimentStatus("user-456", "proj-123", "exp-review", "complete"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Record the completed result with its source and evidence");
        assertThat(experiment.getStatus()).isEqualTo("needs_review");
        verify(experimentRepository, never()).save(experiment);
    }

    @Test
    @DisplayName("createProject validates input and saves default hypothesis and timeline event")
    void testCreateProject() {
        ProjectDraftReq draft = new ProjectDraftReq("Smart Validation", "Founders", "b2b_saas");

        BusinessProjectDto result = projectService.createProject("user-456", draft);

        assertThat(result.name()).contains("Smart Validation");
        assertThat(result.targetCustomer()).isEqualTo("Founders");
        assertThat(result.synthetic()).isFalse();
        verify(hypothesisRepository, times(1)).save(any());
        verify(timelineRepository, times(1)).save(any());
    }

    @Test
    void projectReturnsPrioritizedRisksFromItsExistingHypothesesAndTests() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Hypothesis pricing = new Hypothesis();
        pricing.setId("pricing");
        pricing.setCategory("willingness_to_pay");
        pricing.setStatement("Founders will pay for a weekly report.");
        Hypothesis demand = new Hypothesis();
        demand.setId("demand");
        demand.setCategory("demand");
        demand.setStatement("Founders will commit to a pilot.");
        demand.setRiskiest(true);
        Hypothesis positioning = new Hypothesis();
        positioning.setId("positioning");
        positioning.setCategory("positioning");
        positioning.setStatement("Founders prefer the report over spreadsheets.");
        positioning.setStatus("supported");
        when(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc("proj-123"))
                .thenReturn(List.of(pricing, demand, positioning));

        Experiment followUp = new Experiment();
        followUp.setId("follow-up");
        followUp.setHypothesisId("demand");
        followUp.setStatus("running");
        followUp.setMethod("Offer a pilot to ten founders.");
        Experiment completed = new Experiment();
        completed.setId("completed");
        completed.setHypothesisId("demand");
        completed.setStatus("complete");
        completed.setResultOutcome("failure");
        when(experimentRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(followUp, completed));

        HypothesisEvidenceLink contradiction = new HypothesisEvidenceLink();
        contradiction.setHypothesisId("demand");
        contradiction.setEvidenceId("buyer-rejections");
        contradiction.setRelationship("contradicts");
        when(linkRepository.findByHypothesisIdIn(List.of("pricing", "demand", "positioning")))
                .thenReturn(List.of(contradiction));

        assertThat(projectService.getProject("user-456", "proj-123").risks()).satisfiesExactly(
                risk -> {
                    assertThat(risk.id()).isEqualTo("demand");
                    assertThat(risk.title()).startsWith("Contradicted assumption:");
                    assertThat(risk.severity()).isEqualTo("critical");
                    assertThat(risk.status()).isEqualTo("testing");
                    assertThat(risk.evidenceIds()).containsExactly("buyer-rejections");
                    assertThat(risk.mitigation()).isEqualTo("Offer a pilot to ten founders.");
                },
                risk -> {
                    assertThat(risk.id()).isEqualTo("pricing");
                    assertThat(risk.title()).startsWith("Unvalidated assumption:");
                    assertThat(risk.status()).isEqualTo("open");
                    assertThat(risk.mitigation()).contains("priced pilot");
                });
    }

    @Test
    @DisplayName("Publishing a historical synthetic-tagged project creates a real public page")
    void historicalProjectPublishesRealPage() {
        sampleProject.setSynthetic(true);
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        dev.anlyzr.domain.landingpage.LandingPage page = new dev.anlyzr.domain.landingpage.LandingPage();
        page.setId("page-1");
        page.setProjectId("proj-123");
        when(landingPageRepository.findByIdAndProjectId("page-1", "proj-123")).thenReturn(Optional.of(page));
        dev.anlyzr.domain.subscription.Subscription subscription = new dev.anlyzr.domain.subscription.Subscription();
        subscription.setTier("builder");
        when(subscriptionRepository.findByUserId("user-456")).thenReturn(Optional.of(subscription));

        projectService.publishLandingPage("user-456", "proj-123", "page-1");

        assertThat(page.getState()).isEqualTo("published");
        assertThat(page.getPublishedAt()).isNotNull();
        assertThat(sampleProject.isSynthetic()).isTrue();
    }

    @Test
    @DisplayName("createProject stores an existing business context and gives its goal a testable initial hypothesis")
    void createExistingBusinessProject() {
        ProjectDraftReq draft = new ProjectDraftReq(
                "Acme Analytics", null, "b2b_saas", "existing_business", "ENTER_NEW_MARKET",
                "acme.example", "Analytics software for retailers", "Poland");

        BusinessProjectDto result = projectService.createProject("user-456", draft);

        assertThat(result.subjectType()).isEqualTo("EXISTING_BUSINESS");
        assertThat(result.analysisGoal()).isEqualTo("ENTER_NEW_MARKET");
        assertThat(result.analysisContext().businessName()).isEqualTo("Acme Analytics");
        assertThat(result.website()).isEqualTo("https://acme.example");
        assertThat(result.description()).isEqualTo("Analytics software for retailers");
        verify(projectRepository, atLeastOnce()).save(argThat(project ->
                "EXISTING_BUSINESS".equals(project.getSubjectType()) && "Poland".equals(project.getGeography())));
        verify(sourceRepository).save(argThat(source ->
                "user_supplied".equals(source.getStatus()) && "https://acme.example".equals(source.getUrl())));
        verify(hypothesisRepository).save(argThat(hypothesis ->
                hypothesis.getStatement().contains("Poland") && hypothesis.getStatement().contains("Acme Analytics")));
    }

    @Test
    @DisplayName("existing businesses require a website or short description")
    void existingBusinessNeedsContext() {
        ProjectDraftReq draft = new ProjectDraftReq("Acme", null, null, "EXISTING_BUSINESS", null, null, null, null);

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> projectService.createProject("user-456", draft))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("description or website");
    }

    @Test
    @DisplayName("recordDecision preserves system recommendation while setting user decision")
    void testRecordDecision() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        recordedExperimentEvidence("user_supplied", "customer_statement");

        RecordDecisionReq req = new RecordDecisionReq("pivot", "Strong customer objection on pricing", "Interview quotes", "High churn", "B2C Pricing", "Pivot to B2B enterprise tier");

        BusinessProjectDto result = projectService.recordDecision("user-456", "proj-123", req);

        assertThat(result.userDecision()).isEqualTo("pivot");
        assertThat(result.decision()).isEqualTo("pivot");
        assertThat(result.userDecisionProvenance().verdictReason()).isEqualTo("Strong customer objection on pricing");
    }

    @Test
    void majorDecisionRequiresRecordedExperimentEvidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        RecordDecisionReq req = new RecordDecisionReq("pivot", "Pricing concern", null, null, null, null);

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.recordDecision("user-456", "proj-123", req))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("recorded experiment evidence");
        verify(projectRepository, never()).save(any());
    }

    @Test
    void syntheticResearchDoesNotGroundMajorDecisions() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        recordedExperimentEvidence("synthetic", "external_research");

        for (String decision : List.of("pivot", "pause", "stop")) {
            RecordDecisionReq req = new RecordDecisionReq(decision, "Founder preference", null, null, null, null);
            org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                    projectService.recordDecision("user-456", "proj-123", req))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("recorded experiment evidence");
        }
    }

    @Test
    void completedExperimentEvidencePermitsPauseDecision() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        recordedExperimentEvidence("contradictory", "observed_behavior");

        BusinessProjectDto result = projectService.recordDecision("user-456", "proj-123",
                new RecordDecisionReq("pause", "Measured demand fell below our threshold", null, null, null, null));

        assertThat(result.decision()).isEqualTo("pause");
    }

    @Test
    void branchPromotionRequiresRecordedExperimentEvidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        branch.setChangedTargetCustomer("Operators");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.promoteBranch("user-456", "proj-123", "branch-1", new PromoteBranchReq("exp-1", "experiment-evidence")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Experiment not found in project");
        assertThat(sampleProject.getTargetCustomer()).isEqualTo("Founders");
        assertThat(branch.getStatus()).isNotEqualTo("promoted");
    }

    @Test
    void branchPromotionUsesRecordedExperimentEvidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        branch.setName("Operator segment");
        branch.setChangedTargetCustomer("Operators");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));
        recordedExperimentEvidence("user_supplied", "customer_statement");

        projectService.promoteBranch("user-456", "proj-123", "branch-1", new PromoteBranchReq("exp-1", "experiment-evidence"));

        assertThat(sampleProject.getTargetCustomer()).isEqualTo("Operators");
        assertThat(branch.getStatus()).isEqualTo("promoted");
        assertThat(branch.getSupportingExperimentId()).isEqualTo("exp-1");
        assertThat(branch.getSupportingEvidenceId()).isEqualTo("experiment-evidence");
    }

    @Test
    void branchPromotionRejectsEvidenceFromAnotherExperiment() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        branch.setChangedTargetCustomer("Operators");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));
        Experiment experiment = completedExperiment();
        experiment.setEvidenceGenerated(List.of("other-evidence"));
        when(experimentRepository.findByIdAndProjectId("exp-1", "proj-123")).thenReturn(Optional.of(experiment));

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.promoteBranch("user-456", "proj-123", "branch-1", new PromoteBranchReq("exp-1", "experiment-evidence")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("linked");
        assertThat(branch.getStatus()).isNotEqualTo("promoted");
    }

    @Test
    void branchPromotionRejectsEvidenceFromAnotherProject() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));
        when(experimentRepository.findByIdAndProjectId("exp-1", "proj-123")).thenReturn(Optional.of(completedExperiment()));
        when(evidenceRepository.findByIdAndProjectId("experiment-evidence", "proj-123")).thenReturn(Optional.empty());

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.promoteBranch("user-456", "proj-123", "branch-1", new PromoteBranchReq("exp-1", "experiment-evidence")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("project");
    }

    @Test
    void branchStatusAllowsTestingAndRejectionButNeverDirectPromotion() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        branch.setName("Alternate segment");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));

        projectService.updateBranchStatus("user-456", "proj-123", "branch-1", "testing");
        assertThat(branch.getStatus()).isEqualTo("testing");
        projectService.updateBranchStatus("user-456", "proj-123", "branch-1", "rejected");
        assertThat(branch.getStatus()).isEqualTo("rejected");
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.updateBranchStatus("user-456", "proj-123", "branch-1", "promoted"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("promotion");
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.updateBranchStatus("user-456", "proj-123", "branch-1", null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Invalid branch status");
    }

    @Test
    void promotedBranchCannotBeEditedAfterEvidenceIsRecorded() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch branch = new Branch();
        branch.setId("branch-1");
        branch.setProjectId("proj-123");
        branch.setStatus("promoted");
        branch.setChangedTargetCustomer("Original customer");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(branch));

        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.updateBranch("user-456", "proj-123", "branch-1",
                        new UpdateBranchReq(null, null, null, "Unproven customer", null, null, null)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("promoted branch");
        assertThat(branch.getChangedTargetCustomer()).isEqualTo("Original customer");
    }

    @Test
    void promotingNewDirectionPausesEarlierPromotedBranchWithoutErasingItsEvidence() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Branch previous = new Branch();
        previous.setId("previous");
        previous.setProjectId("proj-123");
        previous.setStatus("promoted");
        previous.setSupportingExperimentId("older-experiment");
        previous.setSupportingEvidenceId("older-evidence");
        Branch next = new Branch();
        next.setId("branch-1");
        next.setProjectId("proj-123");
        next.setName("New direction");
        when(branchRepository.findByIdAndProjectId("branch-1", "proj-123")).thenReturn(Optional.of(next));
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(previous, next));
        recordedExperimentEvidence("user_supplied", "customer_statement");

        projectService.promoteBranch("user-456", "proj-123", "branch-1",
                new PromoteBranchReq("exp-1", "experiment-evidence"));

        assertThat(previous.getStatus()).isEqualTo("paused");
        assertThat(previous.getSupportingExperimentId()).isEqualTo("older-experiment");
        assertThat(previous.getSupportingEvidenceId()).isEqualTo("older-evidence");
        assertThat(next.getStatus()).isEqualTo("promoted");
        verify(projectRepository).findByIdForUpdate("proj-123");

        when(branchRepository.findByIdAndProjectId("previous", "proj-123")).thenReturn(Optional.of(previous));
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                projectService.promoteBranch("user-456", "proj-123", "previous",
                        new PromoteBranchReq("exp-1", "experiment-evidence")))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("previously promoted");
        assertThat(previous.getSupportingExperimentId()).isEqualTo("older-experiment");
        assertThat(previous.getSupportingEvidenceId()).isEqualTo("older-evidence");
    }

    private void recordedExperimentEvidence(String status, String kind) {
        Experiment experiment = completedExperiment();
        Evidence evidence = new Evidence();
        evidence.setId("experiment-evidence");
        evidence.setProjectId("proj-123");
        evidence.setStatus(status);
        evidence.setEvidenceKind(kind);
        when(experimentRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(experiment));
        when(evidenceRepository.findByProjectId("proj-123")).thenReturn(List.of(evidence));
        lenient().when(experimentRepository.findByIdAndProjectId("exp-1", "proj-123")).thenReturn(Optional.of(experiment));
        lenient().when(evidenceRepository.findByIdAndProjectId("experiment-evidence", "proj-123")).thenReturn(Optional.of(evidence));
    }

    private Experiment completedExperiment() {
        Experiment experiment = new Experiment();
        experiment.setId("exp-1");
        experiment.setProjectId("proj-123");
        experiment.setStatus("complete");
        experiment.setActualOutcome("Five buyers declined the offer");
        experiment.setEvidenceGenerated(List.of("experiment-evidence"));
        return experiment;
    }

    @Test
    @DisplayName("founder cannot record build when the linked evidence does not support it")
    void buildDecisionRequiresMeasuredBuyerAction() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        RecordDecisionReq req = new RecordDecisionReq("build", "I want to build now", null, null, null, null);

        org.assertj.core.api.Assertions.assertThatThrownBy(() -> projectService.recordDecision("user-456", "proj-123", req))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Build requires a successful linked test");
    }

    @Test
    @DisplayName("legacy manual build remains recorded but is not presented as the active decision")
    void unsupportedHistoricalBuildIsNotActive() {
        sampleProject.setUserDecision("build");
        sampleProject.setDecision("build");
        sampleProject.setRecommendedDecision("test_demand");
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        BusinessProjectDto result = projectService.getProject("user-456", "proj-123");

        assertThat(result.userDecision()).isEqualTo("build");
        assertThat(result.decision()).isEqualTo("test_demand");

        sampleProject.setRecommendedDecision(null);
        assertThat(projectService.getProject("user-456", "proj-123").decision()).isEqualTo("test_demand");
    }

    @Test
    @DisplayName("saveOutreachMessage adds prospect to readyProspectIds ONLY when message is approved or ready")
    void testOutreachMessageReadiness() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-123");
        when(campaignRepository.findByIdAndProjectId("camp-1", "proj-123")).thenReturn(Optional.of(campaign));
        Prospect prospect = new Prospect();
        prospect.setId("prospect-1"); prospect.setProjectId("proj-123");
        when(prospectRepository.findByIdAndProjectId("prospect-1", "proj-123")).thenReturn(Optional.of(prospect));
        OutreachMessage savedMessage = new OutreachMessage();
        savedMessage.setProspectId("prospect-1"); savedMessage.setReviewState("approved");
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-123", "camp-1"))
                .thenReturn(java.util.List.of(savedMessage));

        SaveOutreachMessageReq req = new SaveOutreachMessageReq(
                null, "prospect-1", "camp-1", "Subject line", "Body text", "approved", null
        );

        projectService.saveOutreachMessage("user-456", "proj-123", req);

        assertThat(campaign.getReadyProspectIds()).contains("prospect-1");
        verify(outreachMessageRepository, times(1)).save(any(OutreachMessage.class));
    }

    @Test
    @DisplayName("Owner-reported replies cannot create verified buyer signals")
    void ownerReportedRepliesStayUnverified() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Campaign campaign = new Campaign(); campaign.setId("camp-1"); campaign.setProjectId("proj-123");
        campaign.setName("Campaign");
        when(campaignRepository.findByIdAndProjectId("camp-1", "proj-123")).thenReturn(Optional.of(campaign));

        Prospect prospectA = new Prospect();
        prospectA.setId("p-A");
        prospectA.setProjectId("proj-123");
        prospectA.setState("contacted");

        when(prospectRepository.findByIdAndProjectId("p-A", "proj-123")).thenReturn(Optional.of(prospectA));

        ReplyReq reply = new ReplyReq("positive", "Let's schedule a call next Tuesday!", "p-A");

        projectService.recordCampaignReplies("user-456", "proj-123", "camp-1", java.util.List.of(reply));

        assertThat(prospectA.getState()).isEqualTo("contacted");
        verify(prospectRepository, never()).save(any());
        verify(sourceRepository).save(argThat(source -> "user_supplied".equals(source.getStatus())
                && source.getNote().contains("not independently verified")));
        verify(claimRepository).save(argThat(claim -> "user_supplied".equals(claim.getStatus())
                && claim.getConfidence() == 0));
        verify(evidenceRepository).save(argThat(evidence -> "user_supplied".equals(evidence.getStatus())
                && "weak".equals(evidence.getStrength())));
        verify(replyInsightRepository, never()).save(any());
    }

    @Test
    void authenticatedInboundReplyStillCreatesVerifiedBuyerSignal() {
        when(projectRepository.findById("proj-123")).thenReturn(Optional.of(sampleProject));
        Campaign campaign = new Campaign(); campaign.setId("camp-1"); campaign.setProjectId("proj-123");
        campaign.setName("Campaign");
        when(campaignRepository.findByIdAndProjectId("camp-1", "proj-123")).thenReturn(Optional.of(campaign));
        Prospect prospect = new Prospect();
        prospect.setId("p-A");
        prospect.setProjectId("proj-123");
        prospect.setState("contacted");
        when(prospectRepository.findByIdAndProjectId("p-A", "proj-123")).thenReturn(Optional.of(prospect));

        projectService.recordInboundReply("proj-123", "camp-1",
                new ReplyReq("positive", "Let's schedule a call", "p-A"));

        assertThat(prospect.getState()).isEqualTo("replied");
        verify(sourceRepository).save(argThat(source -> "verified".equals(source.getStatus())));
        verify(evidenceRepository).save(argThat(evidence -> "verified".equals(evidence.getStatus())));
        verify(replyInsightRepository).save(any());
    }

    @Test
    void replyConcernSuggestsSpecificIdeaTest() {
        dev.anlyzr.domain.reply.ReplyInsight concern = new dev.anlyzr.domain.reply.ReplyInsight();
        concern.setLabel("price_concern");
        concern.setCount(3);
        when(replyInsightRepository.findByProjectId("proj-123")).thenReturn(java.util.List.of(concern));

        projectService.evaluateAndApplyVerdict(sampleProject);

        assertThat(sampleProject.getStrongestContradiction()).contains("3 prospect reply(s)");
        assertThat(sampleProject.getNextRecommendedAction()).contains("smaller offer");
    }

    @Test
    void synthesisUsesOneCallForUnchangedReplies() throws Exception {
        Source source = new Source();
        source.setType("outreach_reply");
        source.setTitle("Outreach Reply: price_concern");
        source.setNote("The current price is too high for our team.");
        source.setCapturedAt(java.time.Instant.now());
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        when(sourceRepository.findByProjectIdOrderByCapturedAtDesc("proj-123")).thenReturn(List.of(source));
        HttpServer server = HttpServer.create(new InetSocketAddress(0), 0);
        java.util.concurrent.atomic.AtomicInteger calls = new java.util.concurrent.atomic.AtomicInteger();
        server.createContext("/v1/chat/completions", exchange -> {
            calls.incrementAndGet();
            byte[] response = new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsBytes(Map.of("choices",
                    List.of(Map.of("message", Map.of("content", "{\"summary\":\"Price concerns recur.\",\"ideaAdjustment\":\"Test a smaller starter plan.\"}")))));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (var output = exchange.getResponseBody()) { output.write(response); }
        });
        server.start();
        try {
            ReflectionTestUtils.setField(projectService, "replyAiKey", "test-key");
            ReflectionTestUtils.setField(projectService, "replyAiModel", "gpt-4o-mini");
            ReflectionTestUtils.setField(projectService, "replyAiUrl", "http://localhost:" + server.getAddress().getPort() + "/v1/chat/completions");
            assertThat(projectService.synthesizeReplies("user-456", "proj-123").replySynthesis().ideaAdjustment())
                    .isEqualTo("Test a smaller starter plan.");
            verify(subscriptionService).consumeCredits("user-456", 1);
            projectService.synthesizeReplies("user-456", "proj-123");
            assertThat(calls).hasValue(1);
        } finally {
            server.stop(0);
        }
    }

    @Test
    void createProjectAutoPopulatesStructuredIcpDeterministicallyAndReplacesGenericBuyerRole() {
        ProjectDraftReq draft = new ProjectDraftReq(
                "Automated compliance audit software for fintech startups in Europe",
                "Target audience",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null
        );

        BusinessProjectDto dto = projectService.createProject("user-456", draft);

        assertThat(dto.icp()).isNotNull();
        assertThat(dto.icp().industries()).isNotEmpty();
        assertThat(dto.icp().companySize()).isNotBlank();
        assertThat(dto.icp().geography()).isEqualTo("Europe");
        assertThat(dto.icp().revenueRange()).isNotBlank();
        assertThat(dto.icp().likelyPain()).isNotBlank();
        assertThat(dto.icp().buyerRole()).isNotBlank();
        assertThat(dto.icp().buyerRole()).isNotEqualToIgnoringCase("Target audience");
    }

    @Test
    void createProjectUsesBedrockIcpExtractionWhenAvailableAndKeepsEditIcpWorking() {
        var bedrockClient = mock(software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient.class);
        var converseResponse = software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse.builder()
                .output(software.amazon.awssdk.services.bedrockruntime.model.ConverseOutput.builder()
                        .message(software.amazon.awssdk.services.bedrockruntime.model.Message.builder()
                                .role(software.amazon.awssdk.services.bedrockruntime.model.ConversationRole.ASSISTANT)
                                .content(software.amazon.awssdk.services.bedrockruntime.model.ContentBlock.fromText("""
                                        {
                                          "industries": ["DevTools", "B2B SaaS"],
                                          "companySize": "50-250 employees",
                                          "geography": "North America",
                                          "revenueRange": "$5M - $30M ARR",
                                          "technologySignals": ["Kubernetes", "GitHub Actions"],
                                          "triggerSignals": ["SOC2 audit preparation"],
                                          "likelyPain": "Engineering leads spend 10+ hours/week on manual release checks.",
                                          "buyerRole": "VP of Engineering"
                                        }
                                        """))
                                .build())
                        .build())
                .build();
        when(bedrockClient.converse(any(software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest.class)))
                .thenReturn(converseResponse);
        projectService.setBedrockClient(bedrockClient);

        ProjectDraftReq draft = new ProjectDraftReq(
                "Release readiness automation for engineering teams",
                "Target audience",
                null, null, null, null, null, null, null, null
        );

        BusinessProjectDto created = projectService.createProject("user-456", draft);
        assertThat(created.icp().buyerRole()).isEqualTo("VP of Engineering");
        assertThat(created.icp().companySize()).isEqualTo("50-250 employees");
        assertThat(created.icp().geography()).isEqualTo("North America");
        assertThat(created.icp().revenueRange()).isEqualTo("$5M - $30M ARR");
        assertThat(created.icp().likelyPain()).contains("Engineering leads");

        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        sampleProject.setIcpBuyerRole("Target audience");
        BusinessProjectDto readWithBlankIcp = projectService.getProject("user-456", "proj-123");
        assertThat(readWithBlankIcp.icp().companySize()).isNotBlank();
        assertThat(readWithBlankIcp.icp().geography()).isNotBlank();
        assertThat(readWithBlankIcp.icp().revenueRange()).isNotBlank();
        assertThat(readWithBlankIcp.icp().likelyPain()).isNotBlank();
        assertThat(readWithBlankIcp.icp().buyerRole()).isNotEqualToIgnoringCase("Target audience");

        BusinessProjectDto edited = projectService.updateIcp("user-456", "proj-123", new IcpProfileDto(
                List.of("Healthcare"),
                "200-1000 employees",
                "United Kingdom",
                "$20M - $100M ARR",
                List.of("HL7 FHIR"),
                List.of("Clinic expansion"),
                "Manual patient intake bottlenecks.",
                "Chief Medical Officer"
        ));
        assertThat(edited.icp().buyerRole()).isEqualTo("Chief Medical Officer");
        assertThat(edited.icp().companySize()).isEqualTo("200-1000 employees");
        assertThat(edited.icp().geography()).isEqualTo("United Kingdom");
        assertThat(edited.icp().revenueRange()).isEqualTo("$20M - $100M ARR");
        assertThat(edited.icp().likelyPain()).isEqualTo("Manual patient intake bottlenecks.");
    }

    @Test
    void publicPageVisitsAndCtaSubmissionsSyncToMatchingLandingPageExperiment() {
        dev.anlyzr.domain.landingpage.LandingPage page = new dev.anlyzr.domain.landingpage.LandingPage();
        page.setId("lp-1");
        page.setProjectId("proj-123");
        page.setHypothesisId("hyp-1");
        page.setSlug("v-test-slug");
        page.setHeadline("Test Landing");
        page.setState("published");
        page.setVisitorCount(0);
        page.setCtaClickCount(0);
        page.setSignupCount(0);

        Experiment matchingExp = new Experiment();
        matchingExp.setId("exp-lp-1");
        matchingExp.setProjectId("proj-123");
        matchingExp.setHypothesisId("hyp-1");
        matchingExp.setType("landing_page");
        matchingExp.setStatus("running");
        matchingExp.setMetricUnit("count");

        Experiment completedExp = new Experiment();
        completedExp.setId("exp-lp-done");
        completedExp.setProjectId("proj-123");
        completedExp.setHypothesisId("hyp-1");
        completedExp.setType("landing_page");
        completedExp.setStatus("complete");
        completedExp.setActualOutcome("Frozen outcome");

        Experiment otherHypothesisExp = new Experiment();
        otherHypothesisExp.setId("exp-lp-other");
        otherHypothesisExp.setProjectId("proj-123");
        otherHypothesisExp.setHypothesisId("hyp-other");
        otherHypothesisExp.setType("landing_page");
        otherHypothesisExp.setStatus("running");

        when(landingPageRepository.findBySlug("v-test-slug")).thenReturn(Optional.of(page));
        when(experimentRepository.findByProjectIdOrderByCreatedAtDesc("proj-123"))
                .thenReturn(List.of(matchingExp, completedExp, otherHypothesisExp));
        when(projectRepository.findById("proj-123")).thenReturn(Optional.of(sampleProject));

        projectService.recordPublicPageView("v-test-slug");
        assertThat(matchingExp.getActualOutcome()).contains("1 visitors").contains("0 signups");
        assertThat(matchingExp.getObservedSampleSize()).isEqualTo(1);
        assertThat(completedExp.getActualOutcome()).isEqualTo("Frozen outcome");
        assertThat(otherHypothesisExp.getActualOutcome()).isNull();

        projectService.recordPublicCtaSubmission("v-test-slug", "founder@acme.com", "Alice", "join_waitlist", null);
        assertThat(matchingExp.getActualOutcome()).contains("1 visitors").contains("1 signups").contains("1 CTA clicks");
        assertThat(matchingExp.getActualValue()).isEqualByComparingTo("1");
        verify(experimentRepository, times(2)).save(matchingExp);
        verify(experimentRepository, never()).save(completedExp);
        verify(experimentRepository, never()).save(otherHypothesisExp);
    }

    @Test
    void bedrockIcpExtractionGatesThroughAiCallBudgetAndFallsBackWhenPausedOrExhausted() {
        software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient bedrockClient =
                mock(software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient.class);
        dev.anlyzr.controlplane.AiCallBudgetService budget =
                mock(dev.anlyzr.controlplane.AiCallBudgetService.class);
        projectService.setBedrockClient(bedrockClient);
        projectService.setAiCallBudgetService(budget);

        when(budget.begin(eq("bedrock-icp"), anyString(), anyInt(), eq(512), eq(0)))
                .thenThrow(new ResponseStatusException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS, "AI calls paused"));

        ProjectDraftReq draft = new ProjectDraftReq(
                "Automated Kubernetes cost rightsizing for platform engineering teams",
                "Platform engineering leaders",
                null, null, null, null, null, null, null, null
        );
        BusinessProjectDto fallbackCreated = projectService.createProject("user-456", draft);
        assertThat(fallbackCreated.icp()).isNotNull();
        assertThat(fallbackCreated.icp().buyerRole()).isNotBlank();
        verifyNoInteractions(bedrockClient);
        verify(budget, never()).complete(anyString(), anyLong(), anyLong(), anyInt(), anyBoolean());
    }

    @Test
    void failedExperimentGeneratesBaselineSnapshotAndPivotBranchesWithoutDuplicates() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        Hypothesis currentHyp = new Hypothesis();
        currentHyp.setId("hyp-initial");
        currentHyp.setProjectId("proj-123");
        currentHyp.setStatement("Founders will pay for automated validation");
        currentHyp.setUnresolvedQuestion("Will founders book a paid pilot?");
        currentHyp.setCurrent(true);
        when(hypothesisRepository.findCurrentByProjectId("proj-123")).thenReturn(Optional.of(currentHyp));

        Experiment exp = new Experiment();
        exp.setId("exp-fail");
        exp.setProjectId("proj-123");
        exp.setHypothesisId("hyp-initial");
        exp.setType("outreach");
        exp.setStatus("running");
        exp.setHypothesis(currentHyp.getStatement());
        exp.setSuccessThreshold(new java.math.BigDecimal("15"));
        exp.setFailureThreshold(new java.math.BigDecimal("5"));
        exp.setMinimumSampleSize(20);
        when(experimentRepository.findByIdAndProjectId("exp-fail", "proj-123")).thenReturn(Optional.of(exp));
        when(experimentRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(exp));

        dev.anlyzr.domain.reply.ReplyInsight objection = new dev.anlyzr.domain.reply.ReplyInsight();
        objection.setId("ri-1");
        objection.setProjectId("proj-123");
        objection.setLabel("price_concern");
        objection.setCount(4);
        when(replyInsightRepository.findByProjectId("proj-123")).thenReturn(List.of(objection));

        List<Branch> storedBranches = new java.util.ArrayList<>();
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenAnswer(inv -> new java.util.ArrayList<>(storedBranches));
        when(branchRepository.save(any(Branch.class))).thenAnswer(inv -> {
            Branch b = inv.getArgument(0);
            storedBranches.removeIf(existing -> existing.getId().equals(b.getId()));
            storedBranches.add(b);
            return b;
        });

        RecordExperimentReq req = new RecordExperimentReq(
                "0/20 booked calls (0% conversion)",
                "complete",
                "Price objection blocked conversions",
                "Zero pilot bookings from cold outreach",
                "demand",
                "strong",
                java.math.BigDecimal.ZERO,
                "failure",
                "pivot",
                "0% conversion vs 5% failure threshold",
                "observed_behavior",
                20,
                java.math.BigDecimal.ZERO,
                "Below failure threshold",
                "observed_behavior",
                "https://example.com/results"
        );

        BusinessProjectDto dto = projectService.recordExperimentResult("user-456", "proj-123", "exp-fail", req);

        assertThat(dto.confidence()).isLessThan(45);
        List<Branch> baselines = storedBranches.stream().filter(b -> "baseline".equals(b.getStatus())).toList();
        List<Branch> suggested = storedBranches.stream().filter(b -> "suggested".equals(b.getStatus())).toList();
        assertThat(baselines).hasSize(1);
        assertThat(baselines.get(0).getChangedTargetCustomer()).isEqualTo("Founders");
        assertThat(baselines.get(0).getChangedValueProp()).isEqualTo("An AI platform for market validation.");
        assertThat(suggested).hasSizeBetween(2, 4);
        assertThat(suggested).allSatisfy(b -> {
            assertThat(b.getParentBranchId()).isEqualTo(baselines.get(0).getId());
            assertThat(b.getIntendedExperiment()).isNotBlank();
            assertThat(b.getUnresolvedQuestion()).isNotBlank();
        });
        assertThat(suggested.stream().map(Branch::getPivotType).distinct().count()).isEqualTo(suggested.size());

        // Second low-score signal (e.g. landing page metrics) should not duplicate pending suggested branches
        dev.anlyzr.domain.landingpage.LandingPage page = new dev.anlyzr.domain.landingpage.LandingPage();
        page.setId("lp-1");
        page.setProjectId("proj-123");
        when(landingPageRepository.findByIdAndProjectId("lp-1", "proj-123")).thenReturn(Optional.of(page));
        int countBefore = storedBranches.size();
        projectService.recordLandingPageMetrics("user-456", "proj-123", "lp-1", new LandingMetricsReq(50, 0, null, null, null, null));
        assertThat(storedBranches).hasSize(countBefore);
    }

    @Test
    void landingPageLowScoreGeneratesPivotBranches() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        dev.anlyzr.domain.landingpage.LandingPage page = new dev.anlyzr.domain.landingpage.LandingPage();
        page.setId("lp-low");
        page.setProjectId("proj-123");
        when(landingPageRepository.findByIdAndProjectId("lp-low", "proj-123")).thenReturn(Optional.of(page));

        List<Branch> storedBranches = new java.util.ArrayList<>();
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenAnswer(inv -> new java.util.ArrayList<>(storedBranches));
        when(branchRepository.save(any(Branch.class))).thenAnswer(inv -> {
            Branch b = inv.getArgument(0);
            storedBranches.add(b);
            return b;
        });

        BusinessProjectDto dto = projectService.recordLandingPageMetrics("user-456", "proj-123", "lp-low", new LandingMetricsReq(100, 0, null, null, null, null));
        assertThat(dto.confidence()).isLessThan(45);
        assertThat(storedBranches.stream().filter(b -> "baseline".equals(b.getStatus())).count()).isEqualTo(1);
        assertThat(storedBranches.stream().filter(b -> "suggested".equals(b.getStatus())).count()).isBetween(2L, 4L);
    }

    @Test
    void outreachReplySynthesisLowScoreGeneratesPivotBranches() {
        sampleProject.setConfidence(20);
        sampleProject.setStrongestContradiction("Prospects cited wrong person and timing concern");
        ReplySynthesisService replySynthesisService = mock(ReplySynthesisService.class);
        ReflectionTestUtils.setField(projectService, "replySynthesisService", replySynthesisService);
        when(replySynthesisService.synthesizeReplies(eq("user-456"), eq("proj-123"), any(), any(), any(), anyBoolean(), any()))
                .thenReturn(sampleProject);

        List<Branch> storedBranches = new java.util.ArrayList<>();
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenAnswer(inv -> new java.util.ArrayList<>(storedBranches));
        when(branchRepository.save(any(Branch.class))).thenAnswer(inv -> {
            Branch b = inv.getArgument(0);
            storedBranches.add(b);
            return b;
        });

        projectService.synthesizeReplies("user-456", "proj-123");
        assertThat(storedBranches.stream().filter(b -> "baseline".equals(b.getStatus())).count()).isEqualTo(1);
        assertThat(storedBranches.stream().filter(b -> "suggested".equals(b.getStatus())).count()).isBetween(2L, 4L);
    }

    @Test
    void selectBranchActivatesWithoutPriorExperimentAndUpdatesProjectArtifacts() {
        sampleProject.setReplySynthesis("Old stale synthesis");
        sampleProject.setIcpBuyerRole("Old Buyer");
        sampleProject.setIcpLikelyPain("Old Pain");
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        Branch oldActive = new Branch();
        oldActive.setId("branch-old-active");
        oldActive.setProjectId("proj-123");
        oldActive.setName("Old Active");
        oldActive.setStatus("active");

        Branch candidate = new Branch();
        candidate.setId("branch-candidate");
        candidate.setProjectId("proj-123");
        candidate.setName("Narrower ICP: DevOps Directors");
        candidate.setReason("Focus on buyers with urgent cloud cost pain");
        candidate.setChangedTargetCustomer("DevOps Directors at Series B SaaS companies");
        candidate.setChangedValueProp("Automated Kubernetes cost rightsizing with 48-hour ROI audit");
        candidate.setUnresolvedQuestion("Will DevOps Directors book a 48-hour cost audit?");
        candidate.setIntendedExperiment("Run landing page test with 48-hour ROI audit CTA");
        candidate.setPivotType("narrower_icp");
        candidate.setStatus("suggested");

        Branch siblingSuggested = new Branch();
        siblingSuggested.setId("branch-sibling");
        siblingSuggested.setProjectId("proj-123");
        siblingSuggested.setName("Sibling Suggested");
        siblingSuggested.setStatus("suggested");

        dev.anlyzr.domain.landingpage.LandingPage existingPage = new dev.anlyzr.domain.landingpage.LandingPage();
        existingPage.setId("lp-1");
        existingPage.setProjectId("proj-123");
        existingPage.setState("draft");
        existingPage.setAudience("Founders");
        existingPage.setHeadline("Old Headline");

        List<Branch> storedBranches = new java.util.ArrayList<>(List.of(oldActive, candidate, siblingSuggested));
        when(branchRepository.findByIdAndProjectId("branch-candidate", "proj-123")).thenReturn(Optional.of(candidate));
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenAnswer(inv -> new java.util.ArrayList<>(storedBranches));
        when(branchRepository.save(any(Branch.class))).thenAnswer(inv -> {
            Branch b = inv.getArgument(0);
            storedBranches.removeIf(existing -> existing.getId().equals(b.getId()));
            storedBranches.add(b);
            return b;
        });
        when(landingPageRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(existingPage));

        BusinessProjectDto dto = projectService.selectBranch("user-456", "proj-123", "branch-candidate");

        assertThat(candidate.getStatus()).isEqualTo("active");
        assertThat(oldActive.getStatus()).isEqualTo("paused");
        assertThat(siblingSuggested.getStatus()).isEqualTo("paused");
        assertThat(storedBranches.stream().filter(b -> "baseline".equals(b.getStatus())).count()).isEqualTo(1);

        assertThat(dto.targetCustomer()).isEqualTo("DevOps Directors at Series B SaaS companies");
        assertThat(dto.originalIdea()).isEqualTo("Automated Kubernetes cost rightsizing with 48-hour ROI audit");
        assertThat(sampleProject.getSubjectDescription()).isEqualTo("Automated Kubernetes cost rightsizing with 48-hour ROI audit");
        assertThat(sampleProject.getReplySynthesis()).isNull();
        assertThat(dto.icp().buyerRole()).isEqualTo("DevOps Directors at Series B SaaS companies");

        verify(hypothesisRepository).clearCurrentForProject("proj-123");
        verify(hypothesisRepository).clearRiskiestForProject("proj-123");
        verify(hypothesisRepository).save(argThat(h ->
                h.isCurrent() && h.isRiskiest() && "untested".equals(h.getStatus())
                        && "DevOps Directors at Series B SaaS companies".equals(h.getTargetCustomer())
                        && "Will DevOps Directors book a 48-hour cost audit?".equals(h.getUnresolvedQuestion())
        ));
        verify(experimentRepository).save(argThat(e ->
                "recommended".equals(e.getStatus())
                        && "landing_page".equals(e.getType())
                        && e.getSuccessThreshold() != null
                        && e.getFailureThreshold() != null
        ));
        verify(landingPageRepository).save(argThat(p ->
                "DevOps Directors at Series B SaaS companies".equals(p.getAudience())
                        && p.getValueProposition().contains("Automated Kubernetes cost rightsizing")
        ));
        verify(timelineRepository).save(argThat(t -> "Branch selected".equals(t.getLabel())));
    }

    @Test
    void createCustomBranchWithActivateImmediatelyPersistsBaselineAndActivates() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        List<Branch> storedBranches = new java.util.ArrayList<>();
        when(branchRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenAnswer(inv -> new java.util.ArrayList<>(storedBranches));
        when(branchRepository.save(any(Branch.class))).thenAnswer(inv -> {
            Branch b = inv.getArgument(0);
            storedBranches.removeIf(existing -> existing.getId().equals(b.getId()));
            storedBranches.add(b);
            return b;
        });

        CreateBranchReq req = new CreateBranchReq(
                "Custom Vertical: Healthcare Clinics",
                null,
                "Founder-defined pivot into outpatient clinics",
                List.of("target_customer", "value_proposition"),
                "Clinic Practice Managers",
                "HIPAA-ready patient intake automation",
                "Will clinic managers commit to a 2-week pilot?",
                "Outreach to 10 clinic managers",
                true,
                "custom"
        );

        BusinessProjectDto dto = projectService.createBranch("user-456", "proj-123", req);

        assertThat(dto.targetCustomer()).isEqualTo("Clinic Practice Managers");
        assertThat(dto.originalIdea()).isEqualTo("HIPAA-ready patient intake automation");
        assertThat(storedBranches.stream().filter(b -> "baseline".equals(b.getStatus())).count()).isEqualTo(1);
        assertThat(storedBranches.stream().filter(b -> "active".equals(b.getStatus())).count()).isEqualTo(1);
        verify(hypothesisRepository).save(argThat(h -> h.isCurrent() && h.isRiskiest()));
        verify(experimentRepository).save(argThat(e -> "recommended".equals(e.getStatus())));
        verify(landingPageRepository).save(argThat(p -> "Clinic Practice Managers".equals(p.getAudience())));
    }

    @Test
    void createProjectWithBlankOrGenericTargetCustomerPopulatesIcpAudienceEverywhereAndOmitsGenericPromptTarget() {
        var bedrockClient = mock(software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient.class);
        var converseResponse = software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse.builder()
                .output(software.amazon.awssdk.services.bedrockruntime.model.ConverseOutput.builder()
                        .message(software.amazon.awssdk.services.bedrockruntime.model.Message.builder()
                                .role(software.amazon.awssdk.services.bedrockruntime.model.ConversationRole.ASSISTANT)
                                .content(software.amazon.awssdk.services.bedrockruntime.model.ContentBlock.fromText("""
                                        {
                                          "industries": ["Construction", "Commercial Real Estate"],
                                          "companySize": "20-100 employees",
                                          "geography": "US regional firms",
                                          "revenueRange": "$5M - $20M",
                                          "technologySignals": ["Procore", "QuickBooks"],
                                          "triggerSignals": ["Monthly lien waiver delays"],
                                          "likelyPain": "Controllers spend days chasing subcontractor lien waivers.",
                                          "buyerRole": "Construction Controllers"
                                        }
                                        """))
                                .build())
                        .build())
                .build();
        when(bedrockClient.converse(any(software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest.class)))
                .thenReturn(converseResponse);
        projectService.setBedrockClient(bedrockClient);

        ProjectDraftReq draft = new ProjectDraftReq(
                "Automated lien waiver reconciliation for subcontractors",
                "",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                "US regional firms"
        );

        BusinessProjectDto dto = projectService.createProject("user-456", draft);

        assertThat(dto.targetCustomer()).isEqualTo("Construction Controllers");
        assertThat(dto.icp().buyerRole()).isEqualTo("Construction Controllers");
        verify(hypothesisRepository).save(argThat(h ->
                "Construction Controllers".equals(h.getTargetCustomer())
                        && h.getStatement().contains("Construction Controllers")
                        && !h.getStatement().contains("Target customers")));
        verify(experimentRepository).save(argThat(e ->
                "Construction Controllers".equals(e.getAudience())
                        && e.getMethod().contains("Construction Controllers")));
        verify(bedrockClient).converse(argThat((software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest req) -> {
            String promptText = req.messages().get(0).content().get(0).text();
            return !promptText.contains("Target customer:") && promptText.contains("Geography hint: US regional firms");
        }));
    }

    @Test
    void updateIcpPropagatesResolvedAudienceToGenericProjectHypothesisExperimentAndLandingPage() {
        sampleProject.setTargetCustomer("Target audience");
        sampleProject.setGeography("Europe");
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        Hypothesis genericHyp = new Hypothesis();
        genericHyp.setId("hyp-generic");
        genericHyp.setProjectId("proj-123");
        genericHyp.setCategory("demand");
        genericHyp.setTargetCustomer("Target customers");
        genericHyp.setCurrent(true);
        when(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc("proj-123")).thenReturn(List.of(genericHyp));

        Experiment activeExp = new Experiment();
        activeExp.setId("exp-generic");
        activeExp.setProjectId("proj-123");
        activeExp.setStatus("running");
        activeExp.setAudience("Target audience · Europe");
        when(experimentRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(activeExp));

        dev.anlyzr.domain.landingpage.LandingPage activePage = new dev.anlyzr.domain.landingpage.LandingPage();
        activePage.setId("lp-generic");
        activePage.setProjectId("proj-123");
        activePage.setState("draft");
        activePage.setAudience("Target buyers");
        when(landingPageRepository.findByProjectIdOrderByCreatedAtDesc("proj-123")).thenReturn(List.of(activePage));

        BusinessProjectDto updated = projectService.updateIcp("user-456", "proj-123", new IcpProfileDto(
                List.of("FinTech"),
                "50-200 employees",
                "Europe",
                "$10M - $50M",
                List.of("Stripe"),
                List.of("PSD2 audit"),
                "Manual compliance reporting",
                "VP of Compliance"
        ));

        assertThat(updated.targetCustomer()).isEqualTo("VP of Compliance in FinTech");
        assertThat(sampleProject.getTargetCustomer()).isEqualTo("VP of Compliance in FinTech");
        assertThat(genericHyp.getTargetCustomer()).isEqualTo("VP of Compliance in FinTech");
        assertThat(activeExp.getAudience()).isEqualTo("VP of Compliance in FinTech");
        assertThat(activePage.getAudience()).isEqualTo("VP of Compliance in FinTech");
        verify(hypothesisRepository).save(genericHyp);
        verify(experimentRepository).save(activeExp);
        verify(landingPageRepository).save(activePage);
    }

    @Test
    void toDtoResolvesLegacyGenericAndGeographyOnlyTargetCustomerFromIcp() {
        sampleProject.setTargetCustomer("Target audience · Europe");
        sampleProject.setGeography("Europe");
        sampleProject.setIcpBuyerRole("Head of Finance / CFO");
        sampleProject.setIcpIndustries(List.of("B2B SaaS"));
        sampleProject.setIcpCompanySize("50-200 employees");
        sampleProject.setIcpGeography("Europe");
        sampleProject.setIcpRevenueRange("$5M - $20M");
        sampleProject.setIcpLikelyPain("Slow month-end close.");

        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        BusinessProjectDto dto = projectService.getProject("user-456", "proj-123");

        assertThat(dto.targetCustomer()).isEqualTo("Head of Finance / CFO in B2B SaaS");

        sampleProject.setTargetCustomer("Europe");
        BusinessProjectDto geoOnlyDto = projectService.getProject("user-456", "proj-123");
        assertThat(geoOnlyDto.targetCustomer()).isEqualTo("Head of Finance / CFO in B2B SaaS");
    }
}
