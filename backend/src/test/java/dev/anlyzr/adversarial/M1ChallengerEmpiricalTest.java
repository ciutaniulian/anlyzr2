package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto;
import dev.anlyzr.api.customdomain.CustomDomainDtos.VerifyDomainResponse;
import dev.anlyzr.api.customdomain.CustomDomainService;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.subscription.SubscriptionService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.team.TeamService;
import dev.anlyzr.controlplane.AiCallBudgetService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.Source;
import dev.anlyzr.domain.evidence.SourceRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.StripeEventRecord;
import dev.anlyzr.domain.subscription.StripeEventRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.net.InetSocketAddress;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "OUTREACH_TRACKING_ENABLED=true",
        "anlyzr.board.worker.enabled=false",
        "anlyzr.reply.ai.model=gpt-4o-mini",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:adversarial-m1;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"
})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
public class M1ChallengerEmpiricalTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ProjectService projectService;
    @Autowired private CustomDomainService customDomainService;
    @Autowired private SubscriptionService subscriptionService;
    @Autowired private TeamService teamService;
    @Autowired private UserRepository userRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private SourceRepository sourceRepository;
    @Autowired private LandingPageRepository landingPageRepository;
    @Autowired private CustomDomainRepository customDomainRepository;
    @SpyBean private SubscriptionRepository subscriptionRepository;
    @Autowired private StripeEventRepository stripeEventRepository;
    @Autowired private TeamMembershipRepository teamMembershipRepository;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private ObjectMapper objectMapper;

    @MockBean private EmailService emailService;
    @SpyBean private AiCallBudgetService aiCallBudgetService;

    private HttpServer mockAiServer;
    private AtomicInteger aiHttpCallCount;

    @BeforeEach
    void setUpServer() throws Exception {
        aiHttpCallCount = new AtomicInteger(0);
        mockAiServer = HttpServer.create(new InetSocketAddress(0), 0);
        mockAiServer.createContext("/v1/chat/completions", exchange -> {
            aiHttpCallCount.incrementAndGet();
            byte[] response = objectMapper.writeValueAsBytes(Map.of("choices",
                    List.of(Map.of("message", Map.of("content", "{\"summary\":\"Pricing feedback themes\",\"ideaAdjustment\":\"Offer freemium tier\"}")))));
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (var os = exchange.getResponseBody()) { os.write(response); }
        });
        mockAiServer.start();

        ReflectionTestUtils.setField(projectService, "replyAiKey", "test-adversarial-key");
        ReflectionTestUtils.setField(projectService, "replyAiModel", "gpt-4o-mini");
        ReflectionTestUtils.setField(projectService, "replyAiUrl", "http://localhost:" + mockAiServer.getAddress().getPort() + "/v1/chat/completions");
    }

    @AfterEach
    void tearDownServer() {
        if (mockAiServer != null) {
            mockAiServer.stop(0);
        }
    }

    // =========================================================================
    // Challenge 1: Reply Synthesis Credit & Budget Hard Gates & Concurrency
    // =========================================================================

    @Test
    @DisplayName("Challenge 1.1: Reply synthesis fails immediately when credits are exhausted without calling AI provider")
    void replySynthesis_failsImmediately_whenCreditsExhausted() {
        User user = createUser();
        Project project = createProject(user);
        addReplySource(project, "Customer says: Too expensive");

        // Drain user subscription credits
        Subscription sub = subscriptionRepository.findByUserId(user.getId()).orElseGet(() -> {
            Subscription s = new Subscription();
            s.setUserId(user.getId());
            s.setTier("free");
            return s;
        });
        sub.setCreditsRemaining(0);
        sub.setLastCreditReset(LocalDate.now());
        subscriptionRepository.saveAndFlush(sub);

        // Synthesis must fail with 402 PAYMENT_REQUIRED
        assertThatThrownBy(() -> projectService.synthesizeReplies(user.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.PAYMENT_REQUIRED));

        // CRITICAL EMPIRICAL ASSERTION: Zero HTTP requests reached the AI endpoint
        assertThat(aiHttpCallCount.get()).isZero();
    }

    @Test
    @DisplayName("Challenge 1.2: Reply synthesis fails immediately when AI call budget is exhausted without calling AI provider")
    void replySynthesis_failsImmediately_whenBudgetAcquireFails() {
        User user = createUser();
        Project project = createProject(user);
        addReplySource(project, "Customer says: Great product");

        // Ensure user has plenty of credits
        Subscription sub = subscriptionRepository.findByUserId(user.getId()).orElseGet(() -> {
            Subscription s = new Subscription();
            s.setUserId(user.getId());
            return s;
        });
        sub.setCreditsRemaining(100);
        sub.setLastCreditReset(LocalDate.now());
        subscriptionRepository.saveAndFlush(sub);

        // Force budget acquisition failure (simulate budget exhausted)
        doThrow(new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Global paid AI attempt budget exhausted"))
                .when(aiCallBudgetService).tryAcquire(anyString(), anyString(), anyInt(), anyInt(), anyInt());

        assertThatThrownBy(() -> projectService.synthesizeReplies(user.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));

        // EMPIRICAL ASSERTION: Zero HTTP requests reached the AI endpoint
        assertThat(aiHttpCallCount.get()).isZero();
    }

    @Test
    @DisplayName("Challenge 1.3: Narrow transaction isolation protects concurrent project edits from being overwritten")
    void replySynthesis_preservesConcurrentModifications_inNarrowTransaction() {
        User user = createUser();
        Project project = createProject(user);
        addReplySource(project, "Customer says: Need custom branding");

        Subscription sub = subscriptionRepository.findByUserId(user.getId()).orElseGet(() -> {
            Subscription s = new Subscription();
            s.setUserId(user.getId());
            return s;
        });
        sub.setCreditsRemaining(10);
        sub.setLastCreditReset(LocalDate.now());
        subscriptionRepository.saveAndFlush(sub);

        // Simulate a concurrent user editing the project name and stage while synthesis is prepared
        Project modifiedConcurrently = projectRepository.findById(project.getId()).orElseThrow();
        modifiedConcurrently.setName("CONCURRENTLY_UPDATED_NAME");
        modifiedConcurrently.setTargetCustomer("CONCURRENT_ENTERPRISE_CUSTOMERS");
        projectRepository.saveAndFlush(modifiedConcurrently);

        // Run synthesis
        var dto = projectService.synthesizeReplies(user.getId(), project.getId());

        // Assert reply synthesis was added
        assertThat(dto.replySynthesis().ideaAdjustment()).isEqualTo("Offer freemium tier");

        // CRITICAL CONCURRENCY ASSERTION: The concurrent changes to project name and targetCustomer are intact!
        Project freshFromDb = projectRepository.findById(project.getId()).orElseThrow();
        assertThat(freshFromDb.getName()).isEqualTo("CONCURRENTLY_UPDATED_NAME");
        assertThat(freshFromDb.getTargetCustomer()).isEqualTo("CONCURRENT_ENTERPRISE_CUSTOMERS");
        assertThat(freshFromDb.getReplySynthesis()).isEqualTo("Pricing feedback themes");
    }

    // =========================================================================
    // Challenge 2: Custom Domain Authorization Stress-Test
    // =========================================================================

    @Test
    @DisplayName("Challenge 2.1: Authorized team member with PROJECT_WRITE can perform all domain operations")
    void customDomain_authorizedEditor_succeedsOnAllOperations() {
        User owner = createUser();
        User editor = createUser();
        grantTeamPlan(owner);

        // Create role with PROJECT_READ and PROJECT_WRITE
        var editorRole = teamService.saveRole(owner.getId(), owner.getId(), null, "DomainEditor",
                Set.of(TeamPermission.PROJECT_READ, TeamPermission.PROJECT_WRITE));
        addMembership(owner, editor, editorRole.id());

        Project project = createProject(owner);
        LandingPage page = createLandingPage(project);

        String domainName = "editor-" + UUID.randomUUID() + ".example.test";

        // 1. Editor can create custom domain
        CustomDomainDto created = customDomainService.createDomain(editor.getId(), project.getId(),
                new CreateCustomDomainRequest(domainName, page.getId()));
        assertThat(created.domain()).isEqualTo(domainName);
        assertThat(created.verificationStatus()).isEqualTo("pending");

        // 2. Editor can list domains
        List<CustomDomainDto> list = customDomainService.listDomains(editor.getId(), project.getId());
        assertThat(list).extracting(CustomDomainDto::id).contains(created.id());

        // 3. Editor can get specific domain
        CustomDomainDto fetched = customDomainService.getDomain(editor.getId(), project.getId(), created.id());
        assertThat(fetched.domain()).isEqualTo(domainName);

        // 4. Editor can simulate-verify domain
        VerifyDomainResponse verified = customDomainService.simulateVerifyDomain(editor.getId(), project.getId(), created.id());
        assertThat(verified.verificationStatus()).isEqualTo("simulated");

        // 5. Editor can delete domain (once unverified or simulated)
        // Set back to pending so delete is allowed
        CustomDomain d = customDomainRepository.findById(created.id()).orElseThrow();
        d.setVerificationStatus("pending");
        customDomainRepository.saveAndFlush(d);

        customDomainService.deleteDomain(editor.getId(), project.getId(), created.id());
        assertThat(customDomainRepository.findById(created.id())).isEmpty();
    }

    @Test
    @DisplayName("Challenge 2.2: Viewer with only PROJECT_READ can read but is FORBIDDEN (403) from mutations")
    void customDomain_readOnlyViewer_canRead_forbiddenFromMutating() {
        User owner = createUser();
        User viewer = createUser();
        grantTeamPlan(owner);

        // Role with ONLY PROJECT_READ
        var viewerRole = teamService.saveRole(owner.getId(), owner.getId(), null, "DomainObserver",
                Set.of(TeamPermission.PROJECT_READ));
        addMembership(owner, viewer, viewerRole.id());

        Project project = createProject(owner);
        LandingPage page = createLandingPage(project);
        String domainName = "viewer-test-" + UUID.randomUUID() + ".example.test";

        // 1. Mutation: createDomain must throw 403 FORBIDDEN
        assertThatThrownBy(() -> customDomainService.createDomain(viewer.getId(), project.getId(),
                new CreateCustomDomainRequest(domainName, page.getId())))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));

        // Create domain as owner
        CustomDomainDto created = customDomainService.createDomain(owner.getId(), project.getId(),
                new CreateCustomDomainRequest(domainName, page.getId()));

        // 2. Read operations: list and get must SUCCEED
        assertThat(customDomainService.listDomains(viewer.getId(), project.getId())).isNotEmpty();
        assertThat(customDomainService.getDomain(viewer.getId(), project.getId(), created.id())).isNotNull();

        // 3. Mutation: simulateVerifyDomain must throw 403 FORBIDDEN
        assertThatThrownBy(() -> customDomainService.simulateVerifyDomain(viewer.getId(), project.getId(), created.id()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));

        // 4. Mutation: verifyDomain must throw 403 FORBIDDEN
        assertThatThrownBy(() -> customDomainService.verifyDomain(viewer.getId(), project.getId(), created.id()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));

        // 5. Mutation: deleteDomain must throw 403 FORBIDDEN
        assertThatThrownBy(() -> customDomainService.deleteDomain(viewer.getId(), project.getId(), created.id()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    @DisplayName("Challenge 2.3: Unauthorized outsider receives 404 NOT_FOUND on all custom domain operations")
    void customDomain_unauthorizedOutsider_receivesNotFound() {
        User owner = createUser();
        User outsider = createUser();

        Project project = createProject(owner);
        LandingPage page = createLandingPage(project);
        String domainName = "outsider-test-" + UUID.randomUUID() + ".example.test";

        CustomDomainDto created = customDomainService.createDomain(owner.getId(), project.getId(),
                new CreateCustomDomainRequest(domainName, page.getId()));

        // Outsider create -> 404
        assertThatThrownBy(() -> customDomainService.createDomain(outsider.getId(), project.getId(),
                new CreateCustomDomainRequest(domainName, page.getId())))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        // Outsider list -> 404
        assertThatThrownBy(() -> customDomainService.listDomains(outsider.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        // Outsider get -> 404
        assertThatThrownBy(() -> customDomainService.getDomain(outsider.getId(), project.getId(), created.id()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        // Outsider delete -> 404
        assertThatThrownBy(() -> customDomainService.deleteDomain(outsider.getId(), project.getId(), created.id()))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(ex -> assertThat(((ResponseStatusException) ex).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    // =========================================================================
    // Challenge 3: Stripe Webhook Failure Durability Under Unhandled Exception
    // =========================================================================

    @Test
    @DisplayName("Challenge 3.1: Stripe webhook failure durably commits status=FAILED and error message even when handler throws")
    void stripeWebhook_failure_durablyCommitsFailedRecordInStripeEvents() {
        String eventId = "evt_fail_test_" + UUID.randomUUID();
        String explodingUserId = "user_explode_" + UUID.randomUUID();
        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "cus_fail_123",
                  "subscription": "sub_fail_123",
                  "metadata": {
                    "userId": "%s",
                    "tier": "pro",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, eventId, explodingUserId, explodingUserId);

        // Make subscription repository fail for this user to simulate a runtime failure inside the business logic
        doThrow(new RuntimeException("Simulated catastrophic database failure during tier application"))
                .when(subscriptionRepository).findByUserIdForUpdate(eq(explodingUserId));

        // Directly test subscriptionService.processWebhook: must rethrow RuntimeException
        assertThatThrownBy(() -> subscriptionService.processWebhook(payload, "mock_signature_test"))
                .isInstanceOf(RuntimeException.class)
                .hasMessageContaining("Simulated catastrophic database failure");

        // CRITICAL EMPIRICAL VERIFICATION:
        // Even though an unhandled RuntimeException was thrown, the event row in stripe_events MUST BE COMMITTED with FAILED!
        Optional<StripeEventRecord> recorded = stripeEventRepository.findById(eventId);
        assertThat(recorded).isPresent();
        assertThat(recorded.get().getStatus()).isEqualTo("FAILED");
        assertThat(recorded.get().getErrorMessage()).contains("Simulated catastrophic database failure");
        assertThat(recorded.get().getProcessedAt()).isNotNull();
    }

    @Test
    @DisplayName("Challenge 3.2: HTTP Webhook endpoint persists FAILED record and returns 500 status on internal failure")
    void stripeWebhook_httpEndpoint_returns500_andLeavesFailedRowInDatabase() throws Exception {
        String eventId = "evt_http_fail_" + UUID.randomUUID();
        String explodingUserId = "user_http_explode_" + UUID.randomUUID();
        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "%s",
                  "customer": "cus_http_123",
                  "subscription": "sub_http_123",
                  "metadata": {
                    "userId": "%s",
                    "tier": "pro",
                    "interval": "monthly"
                  }
                }
              }
            }
            """, eventId, explodingUserId, explodingUserId);

        doThrow(new RuntimeException("Simulated HTTP webhook failure"))
                .when(subscriptionRepository).findByUserIdForUpdate(eq(explodingUserId));

        mockMvc.perform(post("/api/subscription/webhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Stripe-Signature", "mock_sig")
                        .content(payload))
                .andExpect(status().isInternalServerError());

        // Verify that FAILED row was saved and persisted independently!
        Optional<StripeEventRecord> record = stripeEventRepository.findById(eventId);
        assertThat(record).isPresent();
        assertThat(record.get().getStatus()).isEqualTo("FAILED");
        assertThat(record.get().getErrorMessage()).contains("Simulated HTTP webhook failure");
    }

    @Test
    @DisplayName("Challenge 3.3: Real DB exception demonstrates lock timeout/deadlock and lost FAILED status in REQUIRES_NEW")
    void stripeWebhook_realDatabaseFailure_demonstratesLockTimeoutAndLostFailureStatus() {
        String eventId = "evt_deadlock_" + UUID.randomUUID().toString().replace("-", "");
        String payload = String.format("""
            {
              "id": "%s",
              "type": "checkout.session.completed",
              "data": {
                "object": {
                  "client_reference_id": "non_existent_user_%s",
                  "customer": "cus_deadlock",
                  "subscription": "sub_deadlock"
                }
              }
            }
            """, eventId, UUID.randomUUID());

        // Call webhook directly: triggers foreign key constraint violation on subscriptions.user_id
        assertThatThrownBy(() -> subscriptionService.processWebhook(payload, "mock_signature"))
                .isInstanceOf(Exception.class);

        // Under current implementation, REQUIRES_NEW timed out waiting on outer transaction's lock on stripe_events,
        // so the FAILED status was NOT persisted!
        Optional<StripeEventRecord> record = stripeEventRepository.findById(eventId);
        assertThat(record)
                .as("The stripe_events row must be preserved with FAILED status even on real DB exception")
                .isPresent();
        assertThat(record.get().getStatus()).isEqualTo("FAILED");
        assertThat(record.get().getErrorMessage())
                .as("The error message must not be null or blank")
                .isNotNull()
                .isNotBlank();
    }

    // =========================================================================
    // Challenge 4: Outreach Status Reporting Values
    // =========================================================================

    @Test
    @DisplayName("Challenge 4.1: GET /api/auth/outreach-status returns configured trackingEnabled and trackingSupported: true")
    void getOutreachStatus_returnsRealTrackingValues() throws Exception {
        when(emailService.getOutreachProviderStatus()).thenReturn(EmailService.OutreachProviderStatus.CONSOLE_ONLY);
        User user = createUser();
        String token = "Bearer " + jwtUtil.generateToken(user.getId(), user.getEmail());
        mockMvc.perform(get("/api/auth/outreach-status").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingEnabled").value(true))
                .andExpect(jsonPath("$.trackingSupported").value(true));
    }

    // =========================================================================
    // Helper Methods
    // =========================================================================

    private User createUser() {
        User u = new User();
        u.setEmail(UUID.randomUUID() + "@empirical-test.test");
        u.setName("Empirical Challenger User");
        u.setPassword("strong-test-pass");
        return userRepository.saveAndFlush(u);
    }

    private void grantTeamPlan(User user) {
        Subscription s = subscriptionRepository.findByUserId(user.getId()).orElseGet(() -> {
            Subscription sub = new Subscription();
            sub.setUserId(user.getId());
            return sub;
        });
        s.setTier("team");
        s.setCreditsRemaining(2500);
        s.setCreditsTotal(2500);
        s.setBillingInterval("monthly");
        subscriptionRepository.saveAndFlush(s);
    }

    private void addMembership(User owner, User member, String roleKey) {
        TeamMembership m = new TeamMembership();
        m.setOwnerUserId(owner.getId());
        m.setMemberUserId(member.getId());
        m.setRoleKey(roleKey);
        teamMembershipRepository.saveAndFlush(m);
    }

    private Project createProject(User owner) {
        return projectRepository.findById(
                projectService.createProject(owner.getId(), new ProjectDraftReq("Empirical Project", "Target Audience", "b2b_saas")).id()
        ).orElseThrow();
    }

    private LandingPage createLandingPage(Project project) {
        LandingPage lp = new LandingPage();
        lp.setProjectId(project.getId());
        lp.setSlug(UUID.randomUUID().toString());
        lp.setHypothesis("Hypothesis 1");
        lp.setAudience("Audience 1");
        lp.setHeadline("Landing Headline");
        lp.setState("published");
        return landingPageRepository.saveAndFlush(lp);
    }

    private void addReplySource(Project project, String note) {
        Source s = new Source();
        s.setProjectId(project.getId());
        s.setType("outreach_reply");
        s.setTitle("Prospect reply: " + UUID.randomUUID());
        s.setNote(note);
        s.setCapturedAt(Instant.now());
        sourceRepository.saveAndFlush(s);
    }
}
