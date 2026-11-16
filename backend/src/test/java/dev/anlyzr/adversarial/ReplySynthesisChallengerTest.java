package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.subscription.SubscriptionService;
import dev.anlyzr.controlplane.AiCallBudgetService;
import dev.anlyzr.domain.branch.BranchRepository;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.metric.BusinessMetricRepository;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.reply.ReplyInsightRepository;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.timeline.TimelineRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class ReplySynthesisChallengerTest {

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
    @Mock private SubscriptionService subscriptionService;
    @Mock private AiCallBudgetService aiCallBudgetService;

    @InjectMocks
    private ProjectService projectService;

    private Project sampleProject;
    private Source sampleReply;
    private HttpServer mockOpenAiServer;
    private final AtomicInteger serverHitCount = new AtomicInteger(0);

    @BeforeEach
    void setUp() throws IOException {
        sampleProject = new Project();
        sampleProject.setId("proj-challenger-1");
        sampleProject.setUserId("user-challenger-1");
        sampleProject.setName("Autonomous Validator");
        sampleProject.setOriginalIdea("Adversarial AI validation engine");
        sampleProject.setTargetCustomer("CTOs and Security Leads");
        sampleProject.setStage("idea");
        sampleProject.setDecision("research_more");
        sampleProject.setUpdatedAt(Instant.now().minusSeconds(3600));

        sampleReply = new Source();
        sampleReply.setType("outreach_reply");
        sampleReply.setTitle("Prospect Reply: pricing_model");
        sampleReply.setNote("The pricing per seat is prohibitive. We need usage-based tiers.");
        sampleReply.setCapturedAt(Instant.now());

        lenient().when(projectRepository.findByIdAndUserId("proj-challenger-1", "user-challenger-1"))
                .thenReturn(Optional.of(sampleProject));
        lenient().when(sourceRepository.findByProjectIdOrderByCapturedAtDesc("proj-challenger-1"))
                .thenReturn(List.of(sampleReply));
        lenient().when(projectRepository.save(any(Project.class))).thenAnswer(inv -> inv.getArgument(0));

        // Start mock OpenAI HTTP server
        serverHitCount.set(0);
        mockOpenAiServer = HttpServer.create(new InetSocketAddress(0), 0);
        mockOpenAiServer.createContext("/v1/chat/completions", exchange -> {
            serverHitCount.incrementAndGet();
            byte[] response = new ObjectMapper().writeValueAsBytes(Map.of(
                    "choices", List.of(Map.of("message", Map.of("content",
                            "{\"summary\":\"Prospects resist per-seat pricing.\",\"ideaAdjustment\":\"Introduce usage-based trial tier.\"}")))));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (var out = exchange.getResponseBody()) {
                out.write(response);
            }
        });
        mockOpenAiServer.start();

        projectService.setAiCallBudgetService(aiCallBudgetService);
        ReflectionTestUtils.setField(projectService, "replyAiModel", "gpt-4o-mini");
        ReflectionTestUtils.setField(projectService, "replyAiKey", "sk-mock-challenger-key");
        ReflectionTestUtils.setField(projectService, "replyAiUrl", "http://localhost:" + mockOpenAiServer.getAddress().getPort() + "/v1/chat/completions");
    }

    @AfterEach
    void tearDown() {
        if (mockOpenAiServer != null) {
            mockOpenAiServer.stop(0);
        }
    }

    @Test
    @DisplayName("CHALLENGE 1A: Reply synthesis must fail immediately without making outbound HTTP calls when credits are exhausted")
    void synthesizeRepliesFailsImmediatelyWhenInsufficientCredits() {
        doThrow(new ResponseStatusException(HttpStatus.PAYMENT_REQUIRED, "Subscription credits exhausted"))
                .when(subscriptionService).consumeCredits(eq("user-challenger-1"), eq(1));

        assertThatThrownBy(() -> projectService.synthesizeReplies("user-challenger-1", "proj-challenger-1"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.PAYMENT_REQUIRED);
                    assertThat(rse.getReason()).contains("credits exhausted");
                });

        // CRITICAL EMPIRICAL ASSERTIONS:
        // 1. External HTTP server must have received ZERO calls (no token leakage / costs)
        assertThat(serverHitCount.get()).isZero();
        // 2. AiCallBudgetService must NEVER have been asked to acquire budget
        verify(aiCallBudgetService, never()).tryAcquire(anyString(), anyString(), anyInt(), anyInt(), anyInt());
        // 3. Project synthesis must remain unset
        assertThat(sampleProject.getReplySynthesis()).isNull();
    }

    @Test
    @DisplayName("CHALLENGE 1B: Reply synthesis must fail immediately without making outbound HTTP calls when AI attempt budget cannot be acquired")
    void synthesizeRepliesFailsImmediatelyWhenBudgetExhausted() {
        // Credits consume succeeds
        doNothing().when(subscriptionService).consumeCredits(eq("user-challenger-1"), eq(1));
        // Budget tryAcquire throws 429
        when(aiCallBudgetService.tryAcquire(anyString(), anyString(), anyInt(), anyInt(), anyInt()))
                .thenThrow(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Global paid AI attempt budget exhausted"));

        assertThatThrownBy(() -> projectService.synthesizeReplies("user-challenger-1", "proj-challenger-1"))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> {
                    ResponseStatusException rse = (ResponseStatusException) ex;
                    assertThat(rse.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(rse.getReason()).contains("budget exhausted");
                });

        // CRITICAL EMPIRICAL ASSERTIONS:
        // 1. Credits were consumed before the budget check
        verify(subscriptionService).consumeCredits("user-challenger-1", 1);
        // 2. External HTTP server was NEVER called
        assertThat(serverHitCount.get()).isZero();
        // 3. No completion was recorded
        verify(aiCallBudgetService, never()).complete(anyString(), anyLong(), anyLong(), anyInt(), anyBoolean());
        // 4. Project synthesis remains unset
        assertThat(sampleProject.getReplySynthesis()).isNull();
    }

    @Test
    @DisplayName("CHALLENGE 1C: Default reply AI model is gpt-4o-mini, not obsolete gpt-6-luna")
    void defaultModelIsGpt4oMini() throws Exception {
        var field = ProjectService.class.getDeclaredField("replyAiModel");
        var val = field.getAnnotation(org.springframework.beans.factory.annotation.Value.class);
        assertThat(val).isNotNull();
        assertThat(val.value())
                .contains("gpt-4o-mini")
                .doesNotContain("gpt-6-luna");
    }

    @Test
    @DisplayName("CHALLENGE 1D: When external HTTP call fails, AiCallBudgetService.fail is invoked")
    void synthesizeRepliesInvokesBudgetFailOnHttpFailure() {
        doNothing().when(subscriptionService).consumeCredits(eq("user-challenger-1"), eq(1));
        when(aiCallBudgetService.tryAcquire(anyString(), anyString(), anyInt(), anyInt(), anyInt()))
                .thenReturn("attempt-uuid-challenger-1");

        // Point to an invalid endpoint that returns 500
        ReflectionTestUtils.setField(projectService, "replyAiUrl", "http://localhost:" + mockOpenAiServer.getAddress().getPort() + "/v1/nonexistent");

        assertThatThrownBy(() -> projectService.synthesizeReplies("user-challenger-1", "proj-challenger-1"))
                .isInstanceOf(ResponseStatusException.class);

        verify(aiCallBudgetService).fail("attempt-uuid-challenger-1");
        verify(aiCallBudgetService, never()).complete(anyString(), anyLong(), anyLong(), anyInt(), anyBoolean());
    }

    @Test
    @DisplayName("CHALLENGE 1E: Concurrent modification of project metadata is NOT overwritten by stale entity")
    void narrowTransactionPreservesConcurrentProjectUpdates() {
        doNothing().when(subscriptionService).consumeCredits(eq("user-challenger-1"), eq(1));
        when(aiCallBudgetService.tryAcquire(anyString(), anyString(), anyInt(), anyInt(), anyInt()))
                .thenReturn("attempt-uuid-concurrency");

        // Simulate concurrent update occurring in the database while HTTP call is in flight
        Project concurrentlyUpdatedProject = new Project();
        concurrentlyUpdatedProject.setId("proj-challenger-1");
        concurrentlyUpdatedProject.setUserId("user-challenger-1");
        concurrentlyUpdatedProject.setName("CONCURRENTLY_UPDATED_NAME");
        concurrentlyUpdatedProject.setStage("customer_discovery_completed");
        concurrentlyUpdatedProject.setDecision("pivot");
        concurrentlyUpdatedProject.setOriginalIdea(sampleProject.getOriginalIdea());
        concurrentlyUpdatedProject.setTargetCustomer(sampleProject.getTargetCustomer());

        // findByIdForUpdate returns the fresh state with the concurrent modifications
        when(projectRepository.findByIdForUpdate("proj-challenger-1")).thenReturn(Optional.of(concurrentlyUpdatedProject));

        BusinessProjectDto result = projectService.synthesizeReplies("user-challenger-1", "proj-challenger-1");

        assertThat(serverHitCount.get()).isEqualTo(1);
        // Synthesis fields must be populated
        assertThat(result.replySynthesis()).isNotNull();
        assertThat(result.replySynthesis().summary()).isEqualTo("Prospects resist per-seat pricing.");
        assertThat(result.replySynthesis().ideaAdjustment()).isEqualTo("Introduce usage-based trial tier.");

        // The concurrent updates MUST NOT HAVE BEEN OVERWRITTEN!
        assertThat(result.name()).isEqualTo("CONCURRENTLY_UPDATED_NAME");
        assertThat(result.stage()).isEqualTo("customer_discovery_completed");
        assertThat(result.decision()).isEqualTo("pivot");
    }
}
