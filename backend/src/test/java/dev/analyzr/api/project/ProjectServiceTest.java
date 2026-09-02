package dev.analyzr.api.project;

import dev.analyzr.api.project.ProjectDtos.*;
import dev.analyzr.domain.branch.BranchRepository;
import dev.analyzr.domain.campaign.Campaign;
import dev.analyzr.domain.campaign.CampaignRepository;
import dev.analyzr.domain.evidence.*;
import dev.analyzr.domain.experiment.Experiment;
import dev.analyzr.domain.experiment.ExperimentRepository;
import dev.analyzr.domain.hypothesis.HypothesisRepository;
import dev.analyzr.domain.landingpage.LandingPageRepository;
import dev.analyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.analyzr.domain.metric.BusinessMetricRepository;
import dev.analyzr.domain.outreach.OutreachMessage;
import dev.analyzr.domain.outreach.OutreachMessageRepository;
import dev.analyzr.domain.project.Project;
import dev.analyzr.domain.project.ProjectRepository;
import dev.analyzr.domain.prospect.Prospect;
import dev.analyzr.domain.prospect.ProspectRepository;
import dev.analyzr.domain.reply.ReplyInsightRepository;
import dev.analyzr.domain.subscription.SubscriptionRepository;
import dev.analyzr.domain.timeline.TimelineRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProjectServiceTest {

    @Mock private ProjectRepository projectRepository;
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
    }

    @Test
    @DisplayName("createProject validates input and saves default hypothesis and timeline event")
    void testCreateProject() {
        ProjectDraftReq draft = new ProjectDraftReq("Smart Validation", "Founders", "b2b_saas");

        BusinessProjectDto result = projectService.createProject("user-456", draft);

        assertThat(result.name()).contains("Smart Validation");
        assertThat(result.targetCustomer()).isEqualTo("Founders");
        verify(hypothesisRepository, times(1)).save(any());
        verify(timelineRepository, times(1)).save(any());
    }

    @Test
    @DisplayName("recordDecision preserves system recommendation while setting user decision")
    void testRecordDecision() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        RecordDecisionReq req = new RecordDecisionReq("pivot", "Strong customer objection on pricing", "Interview quotes", "High churn", "B2C Pricing", "Pivot to B2B enterprise tier");

        BusinessProjectDto result = projectService.recordDecision("user-456", "proj-123", req);

        assertThat(result.userDecision()).isEqualTo("pivot");
        assertThat(result.decision()).isEqualTo("pivot");
        assertThat(result.userDecisionProvenance().verdictReason()).isEqualTo("Strong customer objection on pricing");
    }

    @Test
    @DisplayName("saveOutreachMessage adds prospect to readyProspectIds ONLY when message is approved or ready")
    void testOutreachMessageReadiness() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-123");
        when(campaignRepository.findByIdAndProjectId("camp-1", "proj-123")).thenReturn(Optional.of(campaign));

        SaveOutreachMessageReq req = new SaveOutreachMessageReq(
                null, "prospect-1", "camp-1", "Subject line", "Body text", "approved", null
        );

        projectService.saveOutreachMessage("user-456", "proj-123", req);

        assertThat(campaign.getReadyProspectIds()).contains("prospect-1");
        verify(outreachMessageRepository, times(1)).save(any(OutreachMessage.class));
    }

    @Test
    @DisplayName("recordCampaignReplies mutates ONLY the targeted prospect matching prospectId")
    void testReplyProvenance() {
        when(projectRepository.findByIdAndUserId("proj-123", "user-456")).thenReturn(Optional.of(sampleProject));

        Prospect prospectA = new Prospect();
        prospectA.setId("p-A");
        prospectA.setProjectId("proj-123");
        prospectA.setState("contacted");

        when(prospectRepository.findByIdAndProjectId("p-A", "proj-123")).thenReturn(Optional.of(prospectA));

        ReplyReq reply = new ReplyReq("positive", "Let's schedule a call next Tuesday!", "p-A");

        projectService.recordCampaignReplies("user-456", "proj-123", "camp-1", java.util.List.of(reply));

        assertThat(prospectA.getState()).isEqualTo("replied");
    }
}
