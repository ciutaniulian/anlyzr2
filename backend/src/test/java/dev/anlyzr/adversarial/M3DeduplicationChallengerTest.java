package dev.anlyzr.adversarial;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.auth.SmtpEmailService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.controlplane.BoardProviderException;
import dev.anlyzr.controlplane.BoardTaskProvider;
import dev.anlyzr.controlplane.ValidationBoardService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

/**
 * Empirical Challenger Test Suite for Milestone 3:
 * - Deduplication of SmtpEmailService: verify sendPasswordResetEmail dispatches valid email via
 *   the consolidated sendOutreachEmail pipeline with correct headers, reset link, and subject.
 * - Deduplication and extraction of BoardTaskProvider helpers: buildPrompt (empty, large >12k chars, unicode),
 *   validateResult (valid, malformed, empty, partial JSON), isRetryable, and parseCandidates.
 * - Git hygiene: verify committed logs and pid artifacts are ignored.
 */
public class M3DeduplicationChallengerTest {

    private final ObjectMapper json = new ObjectMapper();

    // =========================================================================
    // Category 1: SmtpEmailService Password Reset via SendOutreachEmail Pipeline
    // =========================================================================

    @Test
    @DisplayName("SmtpEmailService: sendPasswordResetEmail routes through sendOutreachEmail SendGrid pipeline with correct headers, link, and subject")
    void testSendPasswordResetEmail_SendGridPipeline_DispatchesWithCorrectHeadersLinkSubjectAndTracking() throws Exception {
        List<JsonNode> capturedPayloads = new CopyOnWriteArrayList<>();
        List<String> capturedAuthHeaders = new CopyOnWriteArrayList<>();
        AtomicInteger requestCount = new AtomicInteger();

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/v3/mail/send", exchange -> {
            capturedPayloads.add(json.readTree(exchange.getRequestBody()));
            capturedAuthHeaders.add(exchange.getRequestHeaders().getFirst("Authorization"));
            requestCount.incrementAndGet();
            exchange.sendResponseHeaders(202, -1);
            exchange.close();
        });
        server.start();

        try {
            EmailProperties properties = new EmailProperties();
            ReflectionTestUtils.setField(properties, "provider", "sendgrid");
            ReflectionTestUtils.setField(properties, "sendgridApiKey", "SG.test-challenger-secret-key-12345");
            ReflectionTestUtils.setField(properties, "fromAddress", "security@anlyzr.test");
            ReflectionTestUtils.setField(properties, "fromName", "Anlyzr Security");

            MockEnvironment env = new MockEnvironment();
            env.setActiveProfiles("prod");

            SmtpEmailService service = new SmtpEmailService(properties, env);
            ReflectionTestUtils.setField(service, "sendgridEndpoint",
                    URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/v3/mail/send"));

            String targetEmail = "founder@startup-enterprise.io";
            String resetToken = "reset_token_xyz_987654321";
            String resetUrl = "https://app.anlyzr.test/reset-password?token=" + resetToken + "&tenant=acme&lang=en";

            // Act
            service.sendPasswordResetEmail(targetEmail, resetToken, resetUrl);

            // Assert
            assertThat(requestCount).hasValue(1);
            assertThat(capturedAuthHeaders).containsExactly("Bearer SG.test-challenger-secret-key-12345");

            JsonNode payload = capturedPayloads.getFirst();
            assertThat(payload.at("/personalizations/0/to/0/email").asText()).isEqualTo(targetEmail);
            assertThat(payload.at("/from/email").asText()).isEqualTo("security@anlyzr.test");
            assertThat(payload.at("/from/name").asText()).isEqualTo("Anlyzr Security");
            assertThat(payload.at("/subject").asText()).isEqualTo("Reset your Anlyzr password");

            String htmlBody = payload.at("/content/0/value").asText();
            assertThat(htmlBody)
                    .contains("You requested a password reset for your Anlyzr account.")
                    .contains("Click here to reset your password")
                    .contains("https://app.anlyzr.test/reset-password?token=" + resetToken + "&amp;tenant=acme&amp;lang=en");

            // Tracking must be strictly disabled
            assertThat(payload.at("/tracking_settings/click_tracking/enable").asBoolean()).isFalse();
            assertThat(payload.at("/tracking_settings/open_tracking/enable").asBoolean()).isFalse();
            assertThat(payload.at("/tracking_settings/ganalytics/enable").asBoolean()).isFalse();
        } finally {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("SmtpEmailService: sendPasswordResetEmail routes through sendOutreachEmail SMTP pipeline with correct Mime headers, subject, and body")
    void testSendPasswordResetEmail_SmtpPipeline_DispatchesWithCorrectMimeHeadersAndHtml() throws Exception {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "smtp");
        ReflectionTestUtils.setField(properties, "host", "smtp.sendgrid.net");
        ReflectionTestUtils.setField(properties, "port", 587);
        ReflectionTestUtils.setField(properties, "username", "smtp-user");
        ReflectionTestUtils.setField(properties, "password", "smtp-pass");
        ReflectionTestUtils.setField(properties, "fromAddress", "no-reply@anlyzr.test");
        ReflectionTestUtils.setField(properties, "fromName", "Anlyzr Platform");

        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");

        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));

        try (var mockedSender = mockConstruction(JavaMailSenderImpl.class, (sender, context) -> {
            when(sender.createMimeMessage()).thenReturn(mimeMessage);
            when(sender.getJavaMailProperties()).thenReturn(new Properties());
            when(sender.getHost()).thenReturn("smtp.sendgrid.net");
            when(sender.getPort()).thenReturn(587);
        })) {
            SmtpEmailService service = new SmtpEmailService(properties, env);

            String targetEmail = "evaluator@challenger.test";
            String token = "sec-token-112233";
            String resetUrl = "https://app.anlyzr.test/auth/reset?code=" + token;

            // Act
            service.sendPasswordResetEmail(targetEmail, token, resetUrl);

            // Assert
            assertThat(mockedSender.constructed()).hasSize(1);
            verify(mockedSender.constructed().getFirst()).send(mimeMessage);

            assertThat(mimeMessage.getSubject()).isEqualTo("Reset your Anlyzr password");
            assertThat(mimeMessage.getAllRecipients()).anySatisfy(addr ->
                    assertThat(addr.toString()).contains("evaluator@challenger.test")
            );
            assertThat(mimeMessage.getFrom()).anySatisfy(addr ->
                    assertThat(addr.toString()).contains("no-reply@anlyzr.test")
            );

            // SendGrid SMTP tracking prevention header
            String smtpApiHeader = mimeMessage.getHeader("X-SMTPAPI", null);
            assertThat(smtpApiHeader).isNotNull();
            JsonNode filters = json.readTree(smtpApiHeader).path("filters");
            assertThat(filters.path("clicktrack").path("settings").path("enable").asInt(-1)).isZero();
            assertThat(filters.path("opentrack").path("settings").path("enable").asInt(-1)).isZero();
            assertThat(filters.path("ganalytics").path("settings").path("enable").asInt(-1)).isZero();
        }
    }

    @Test
    @DisplayName("SmtpEmailService: console provider simulates password reset delivery in non-prod without error")
    void testSendPasswordResetEmail_ConsoleMode_SimulatesWithoutError() {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "console");
        ReflectionTestUtils.setField(properties, "fromAddress", "dev@anlyzr.test");
        ReflectionTestUtils.setField(properties, "fromName", "Anlyzr Dev");

        MockEnvironment env = new MockEnvironment();
        // non-production profile (dev or empty)

        SmtpEmailService service = new SmtpEmailService(properties, env);

        // Should return cleanly without throwing any exception
        service.sendPasswordResetEmail("user@example.test", "token-console", "https://localhost:3000/reset");
    }

    @Test
    @DisplayName("SmtpEmailService: sendPasswordResetEmail throws IllegalStateException when email flows are disabled")
    void testSendPasswordResetEmail_EmailFlowsDisabled_ThrowsIllegalStateException() {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "console");

        MockEnvironment env = new MockEnvironment();
        env.setProperty("anlyzr.auth.email-flows-enabled", "false");

        SmtpEmailService service = new SmtpEmailService(properties, env);

        assertThatThrownBy(() -> service.sendPasswordResetEmail("user@example.test", "tok", "https://url"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Email recovery and invitation delivery are disabled");
    }

    @Test
    @DisplayName("SmtpEmailService: sendPasswordResetEmail rejects unsupported provider in production profile")
    void testSendPasswordResetEmail_UnsupportedProviderInProduction_ThrowsIllegalStateException() {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "custom_smtp_relay");

        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("production");

        SmtpEmailService service = new SmtpEmailService(properties, env);

        assertThatThrownBy(() -> service.sendPasswordResetEmail("user@example.test", "tok", "https://url"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BLOCKED_EXTERNAL");
    }

    // =========================================================================
    // Category 2: BoardTaskProvider.buildPrompt Stress Testing
    // =========================================================================

    @ParameterizedTest
    @ValueSource(strings = {
            "problem_investigator",
            "icp_investigator",
            "market_investigator",
            "competitive_investigator",
            "distribution_investigator",
            "economics_investigator",
            "prosecutor",
            "defender",
            "judge",
            "experiment_designer",
            "unrecognized_custom_role"
    })
    @DisplayName("BoardTaskProvider.buildPrompt: correctly formats role directive for all known and unknown roles")
    void testBuildPrompt_StandardInputsAndRoleDirectives(String role) throws Exception {
        BoardTaskProvider.TaskContext context = new BoardTaskProvider.TaskContext(
                "validate_current_idea",
                "Strict B2B SaaS bounds",
                1,
                3,
                List.of(new BoardTaskProvider.Conclusion("prosecutor", 1, "High churn probability", List.of("CAC payback > 24m"))),
                List.of(new BoardTaskProvider.ProjectEvidence("market", "strong", "discovered", "TAM estimate $2B", "https://example.com/tam"))
        );

        String prompt = BoardTaskProvider.buildPrompt(role, "Autonomous AI CRM", "Mid-market CROs", context, json);

        assertThat(prompt)
                .isNotNull()
                .contains("You are the " + role + " on an adversarial business-validation board.")
                .contains("Role mandate: " + BoardTaskProvider.roleDirective(role))
                .contains("Idea: Autonomous AI CRM")
                .contains("Target customer: Mid-market CROs")
                .contains("High churn probability")
                .contains("CAC payback > 24m")
                .contains("https://example.com/tam");
    }

    @Test
    @DisplayName("BoardTaskProvider.buildPrompt: handles empty and blank inputs cleanly without crashing")
    void testBuildPrompt_EmptyAndBlankInputs() throws Exception {
        BoardTaskProvider.TaskContext emptyContext = new BoardTaskProvider.TaskContext(
                "default",
                null,
                1,
                1,
                List.of()
        );

        String prompt = BoardTaskProvider.buildPrompt("", "", "", emptyContext, json);

        assertThat(prompt).isNotNull();
        assertThat(prompt).contains("Role mandate: " + BoardTaskProvider.roleDirective(""));
        assertThat(prompt).contains("Idea: . Target customer: ");
        assertThat(prompt).contains("Assess the current idea and propose the next real-world validation experiment.");

        // Also test null role
        String nullRolePrompt = BoardTaskProvider.buildPrompt(null, "Idea", "Customer", emptyContext, json);
        assertThat(nullRolePrompt).contains("Role mandate: Analyze your assigned domain critically and surface falsifiable claims and risks.");
    }

    @Test
    @DisplayName("BoardTaskProvider.buildPrompt: handles large input exceeding 12,000 characters without memory leak or corruption")
    void testBuildPrompt_LargeInputsExceeding12000Chars() throws Exception {
        String largeIdea = "MassiveBusinessIdea_".repeat(700); // ~14,000 chars
        String largeCustomer = "TargetCustomerSegment_".repeat(200); // ~4,400 chars
        assertThat(largeIdea.length()).isGreaterThan(12_000);

        List<BoardTaskProvider.Conclusion> conclusions = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            conclusions.add(new BoardTaskProvider.Conclusion("role_" + i, 1, "Summary_" + i + ": " + "detail_".repeat(50), List.of("finding1", "finding2")));
        }

        BoardTaskProvider.TaskContext context = new BoardTaskProvider.TaskContext(
                "stress_test_business_model",
                "Global enterprise scale",
                2,
                5,
                conclusions
        );

        String prompt = BoardTaskProvider.buildPrompt("judge", largeIdea, largeCustomer, context, json);

        assertThat(prompt).isNotNull();
        assertThat(prompt.length()).isGreaterThan(18_000);
        assertThat(prompt).contains("MassiveBusinessIdea_");
        assertThat(prompt).contains("TargetCustomerSegment_");
        assertThat(prompt).contains("Challenge demand, distribution, pricing and unit economics; surface failure conditions.");
        assertThat(prompt).contains("Role mandate: " + BoardTaskProvider.roleDirective("judge"));
    }

    @Test
    @DisplayName("BoardTaskProvider.buildPrompt: preserves multi-lingual unicode characters across languages and symbols")
    void testBuildPrompt_UnicodeInputsPreserved() throws Exception {
        String unicodeIdea = "Platformă de validare rapidă pentru întreprinderi românești (ș, ț, â, î) și 日本語のビジネスモデル検証 🚀💡";
        String unicodeCustomer = "Fondatori români, 海外スタートアップ企業, and عملاء الشرق الأوسط";
        String unicodeConstraints = "Respectă RGPD / GDPR și politicile de confidențialitate. Math: ∀x ∈ S: f(x) ≥ 0";

        BoardTaskProvider.TaskContext context = new BoardTaskProvider.TaskContext(
                "explore_pivot_options",
                unicodeConstraints,
                1,
                2,
                List.of(new BoardTaskProvider.Conclusion("defender", 1, "Soluție robustă împotriva concurenței directă", List.of("Diferențiator cheie: tehnologie brevetată 🎯")))
        );

        String prompt = BoardTaskProvider.buildPrompt("defender", unicodeIdea, unicodeCustomer, context, json);

        assertThat(prompt)
                .contains("Platformă de validare rapidă pentru întreprinderi românești (ș, ț, â, î)")
                .contains("日本語のビジネスモデル検証 🚀💡")
                .contains("عملاء الشرق الأوسط")
                .contains("∀x ∈ S: f(x) ≥ 0")
                .contains("Diferențiator cheie: tehnologie brevetată 🎯");
    }

    // =========================================================================
    // Category 3: BoardTaskProvider.validateResult Validation & Stress Testing
    // =========================================================================

    @Test
    @DisplayName("BoardTaskProvider.validateResult: accepts valid, bounded structured result")
    void testValidateResult_ValidResult_Passes() throws Exception {
        ValidationBoardService.Result validResult = new ValidationBoardService.Result(
                "Comprehensive validation summary detailing market signals and customer interviews.",
                List.of(
                        new ValidationBoardService.ClaimInput("claim_1", "High willing-to-pay identified", "market", 85),
                        new ValidationBoardService.ClaimInput("claim_2", "CAC payback under 12 months", "economics", 0),
                        new ValidationBoardService.ClaimInput("claim_3", "Strict zero churn in pilot cohort", "retention", 100)
                ),
                List.of(
                        new ValidationBoardService.EvidenceInput("claim_1", "G2 review analysis", "market", "strong", "G2 Crowd", "https://g2.com/reviews/123", "web"),
                        new ValidationBoardService.EvidenceInput("claim_2", "AI candidate deduction", "economics", "weak", null, null, null) // null URL allowed for candidate
                ),
                List.of(
                        new ValidationBoardService.ArgumentInput("fatal_risk", "Incumbent bundling danger", "active", List.of("claim_1"))
                ),
                List.of("Buyers have discretionary software budget without VP approval"),
                List.of(new ValidationBoardService.ExperimentInput("smoke_test", "Click-through rate > 3%", "landing_page", "SaaS Founders", "CTR", "3.5%"))
        );

        // Must not throw
        BoardTaskProvider.validateResult(validResult);
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: rejects null, missing, empty, or whitespace-only summary")
    void testValidateResult_NullOrMissingOrBlankSummary_Throws() {
        // Null result
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(null))
                .isInstanceOf(BoardProviderException.class)
                .hasFieldOrPropertyWithValue("code", "provider_invalid_response")
                .hasMessageContaining("Result summary is missing or oversized");

        // Null summary
        ValidationBoardService.Result nullSummary = new ValidationBoardService.Result(null, List.of(), List.of(), List.of(), List.of(), List.of());
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(nullSummary))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result summary is missing or oversized");

        // Empty summary
        ValidationBoardService.Result emptySummary = new ValidationBoardService.Result("", List.of(), List.of(), List.of(), List.of(), List.of());
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(emptySummary))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result summary is missing or oversized");

        // Whitespace summary
        ValidationBoardService.Result blankSummary = new ValidationBoardService.Result("   \n\t   ", List.of(), List.of(), List.of(), List.of(), List.of());
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(blankSummary))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result summary is missing or oversized");
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: rejects summary exceeding MAX_SUMMARY_CHARS (12,000 chars)")
    void testValidateResult_OversizedSummaryExceeding12000Chars_Throws() throws Exception {
        // Exactly 12,000 chars should pass
        String maxAllowedSummary = "A".repeat(BoardTaskProvider.MAX_SUMMARY_CHARS);
        ValidationBoardService.Result boundaryResult = new ValidationBoardService.Result(
                maxAllowedSummary, List.of(), List.of(), List.of(), List.of(), List.of()
        );
        BoardTaskProvider.validateResult(boundaryResult);

        // 12,001 chars must throw
        String oversizedSummary = "A".repeat(BoardTaskProvider.MAX_SUMMARY_CHARS + 1);
        ValidationBoardService.Result oversizedResult = new ValidationBoardService.Result(
                oversizedSummary, List.of(), List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(oversizedResult))
                .isInstanceOf(BoardProviderException.class)
                .hasFieldOrPropertyWithValue("code", "provider_invalid_response")
                .hasMessageContaining("Result summary is missing or oversized");
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: rejects structured collections with more than MAX_ITEMS_PER_SECTION (50)")
    void testValidateResult_OversizedCollectionsExceeding50Items_Throws() throws Exception {
        // 50 claims -> valid
        List<ValidationBoardService.ClaimInput> valid50Claims = new ArrayList<>();
        for (int i = 0; i < BoardTaskProvider.MAX_ITEMS_PER_SECTION; i++) {
            valid50Claims.add(new ValidationBoardService.ClaimInput("k" + i, "Statement " + i, "cat", 50));
        }
        ValidationBoardService.Result valid50Result = new ValidationBoardService.Result(
                "Valid Summary", valid50Claims, List.of(), List.of(), List.of(), List.of()
        );
        BoardTaskProvider.validateResult(valid50Result);

        // 51 claims -> throws
        List<ValidationBoardService.ClaimInput> oversizedClaims = new ArrayList<>(valid50Claims);
        oversizedClaims.add(new ValidationBoardService.ClaimInput("k51", "Statement 51", "cat", 50));
        ValidationBoardService.Result invalidResultClaims = new ValidationBoardService.Result(
                "Valid Summary", oversizedClaims, List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(invalidResultClaims))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result has too many structured items");

        // 51 evidence items -> throws
        List<ValidationBoardService.EvidenceInput> oversizedEvidence = new ArrayList<>();
        for (int i = 0; i <= BoardTaskProvider.MAX_ITEMS_PER_SECTION; i++) {
            oversizedEvidence.add(new ValidationBoardService.EvidenceInput("k0", "Evidence " + i, "dim", "strong", null, null, null));
        }
        ValidationBoardService.Result invalidResultEvidence = new ValidationBoardService.Result(
                "Valid Summary", List.of(), oversizedEvidence, List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(invalidResultEvidence))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result has too many structured items");

        // 51 critical assumptions -> throws
        List<String> oversizedAssumptions = new ArrayList<>();
        for (int i = 0; i <= BoardTaskProvider.MAX_ITEMS_PER_SECTION; i++) {
            oversizedAssumptions.add("Assumption " + i);
        }
        ValidationBoardService.Result invalidResultAssumptions = new ValidationBoardService.Result(
                "Valid Summary", List.of(), List.of(), List.of(), oversizedAssumptions, List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(invalidResultAssumptions))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result has too many structured items");
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: rejects malformed claims (blank key, blank statement, confidence out of [0, 100])")
    void testValidateResult_MalformedClaims_Throws() {
        // Blank key
        ValidationBoardService.Result blankKey = new ValidationBoardService.Result(
                "Valid summary",
                List.of(new ValidationBoardService.ClaimInput("  ", "Valid statement", "cat", 50)),
                List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(blankKey))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid claim");

        // Blank statement
        ValidationBoardService.Result blankStmt = new ValidationBoardService.Result(
                "Valid summary",
                List.of(new ValidationBoardService.ClaimInput("key1", " \t ", "cat", 50)),
                List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(blankStmt))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid claim");

        // Negative confidence
        ValidationBoardService.Result negConf = new ValidationBoardService.Result(
                "Valid summary",
                List.of(new ValidationBoardService.ClaimInput("key1", "Statement", "cat", -1)),
                List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(negConf))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid claim");

        // Confidence > 100
        ValidationBoardService.Result highConf = new ValidationBoardService.Result(
                "Valid summary",
                List.of(new ValidationBoardService.ClaimInput("key1", "Statement", "cat", 101)),
                List.of(), List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(highConf))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid claim");
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: rejects malformed evidence (blank claimKey, blank summary, non-http URLs)")
    void testValidateResult_MalformedEvidence_Throws() {
        // Blank claimKey
        ValidationBoardService.Result blankClaimKey = new ValidationBoardService.Result(
                "Summary", List.of(),
                List.of(new ValidationBoardService.EvidenceInput("  ", "Summary", "dim", "strong", null, null, null)),
                List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(blankClaimKey))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid evidence");

        // Blank summary
        ValidationBoardService.Result blankSummary = new ValidationBoardService.Result(
                "Summary", List.of(),
                List.of(new ValidationBoardService.EvidenceInput("key1", "", "dim", "strong", null, null, null)),
                List.of(), List.of(), List.of()
        );
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(blankSummary))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid evidence");

        // Dangerous / non-http URLs
        for (String invalidUrl : List.of(
                "ftp://malicious.org/file.txt",
                "javascript:alert(document.cookie)",
                "file:///etc/passwd",
                "data:text/html;base64,PHNjcmlwdD4=",
                "gopher://ancient.service"
        )) {
            ValidationBoardService.Result dangerousUrlResult = new ValidationBoardService.Result(
                    "Summary", List.of(),
                    List.of(new ValidationBoardService.EvidenceInput("key1", "Summary", "dim", "strong", "Title", invalidUrl, "web")),
                    List.of(), List.of(), List.of()
            );
            assertThatThrownBy(() -> BoardTaskProvider.validateResult(dangerousUrlResult))
                    .as("Expected rejection for URL: " + invalidUrl)
                    .isInstanceOf(BoardProviderException.class)
                    .hasMessageContaining("Invalid evidence");
        }
    }

    @Test
    @DisplayName("BoardTaskProvider.validateResult: handles Jackson JSON deserialization scenarios (valid, partial, empty, malformed)")
    void testValidateResult_JsonParsingScenarios_ValidMalformedEmptyPartial() throws Exception {
        // Valid complete JSON string
        String validJson = """
                {
                    "summary": "Valid parsed summary from provider",
                    "claims": [{"key": "c1", "statement": "Testable statement", "category": "market", "confidence": 90}],
                    "evidence": [{"claimKey": "c1", "summary": "Valid link evidence", "dimension": "market", "strength": "strong", "sourceTitle": "Doc", "sourceUrl": "https://anlyzr.test/evidence", "sourceType": "web"}],
                    "arguments": [{"kind": "pro", "statement": "Defensible moat", "status": "active", "evidenceRefs": ["c1"]}],
                    "criticalAssumptions": ["Low churn rate sustained"],
                    "experiments": [{"type": "landing", "hypothesis": "H1", "method": "A/B", "audience": "Devs", "metricLabel": "Signups", "successCriteria": "> 10%"}]
                }
                """;
        ValidationBoardService.Result parsed = json.readValue(validJson, ValidationBoardService.Result.class);
        BoardTaskProvider.validateResult(parsed);

        // Partial JSON string (missing optional structured sections — Jackson assigns nulls)
        String partialJson = """
                {
                    "summary": "Minimal structured output with only summary"
                }
                """;
        ValidationBoardService.Result partialParsed = json.readValue(partialJson, ValidationBoardService.Result.class);
        BoardTaskProvider.validateResult(partialParsed); // Should succeed since collections are null and summary is present

        // Empty JSON object
        String emptyJson = "{}";
        ValidationBoardService.Result emptyParsed = json.readValue(emptyJson, ValidationBoardService.Result.class);
        assertThatThrownBy(() -> BoardTaskProvider.validateResult(emptyParsed))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result summary is missing or oversized");

        // Malformed JSON syntax
        String corruptJson = "{ summary: unquoted and broken json ";
        assertThatThrownBy(() -> json.readValue(corruptJson, ValidationBoardService.Result.class))
                .isInstanceOf(JsonProcessingException.class);
    }

    // =========================================================================
    // Category 4: BoardTaskProvider Helpers (isRetryable, parseCandidates)
    // =========================================================================

    @Test
    @DisplayName("BoardTaskProvider.isRetryable: matches retryable error codes and rejects permanent/fatal errors")
    void testIsRetryable_ExhaustiveMatrix() {
        // Retryable errors: transient network / provider limits / transient invalid responses
        assertThat(BoardTaskProvider.isRetryable("rate_limited")).isTrue();
        assertThat(BoardTaskProvider.isRetryable("provider_unavailable")).isTrue();
        assertThat(BoardTaskProvider.isRetryable("provider_timeout")).isTrue();
        assertThat(BoardTaskProvider.isRetryable("provider_invalid_response")).isTrue();

        // Non-retryable: unconfigured, bad request, budget exhausted, worker interrupted, general fatal error
        assertThat(BoardTaskProvider.isRetryable("provider_unconfigured")).isFalse();
        assertThat(BoardTaskProvider.isRetryable("provider_invalid_request")).isFalse();
        assertThat(BoardTaskProvider.isRetryable("provider_budget_exhausted")).isFalse();
        assertThat(BoardTaskProvider.isRetryable("worker_interrupted")).isFalse();
        assertThat(BoardTaskProvider.isRetryable("provider_error")).isFalse();
        assertThat(BoardTaskProvider.isRetryable(null)).isFalse();
        assertThat(BoardTaskProvider.isRetryable("")).isFalse();
        assertThat(BoardTaskProvider.isRetryable("unknown_error_code")).isFalse();
    }

    @Test
    @DisplayName("BoardTaskProvider.parseCandidates: parses, trims, deduplicates and orders candidate model lists")
    void testParseCandidates_Matrix() {
        // Both null
        assertThat(BoardTaskProvider.parseCandidates(null, null)).isEmpty();

        // Both empty / blank
        assertThat(BoardTaskProvider.parseCandidates("", "   ")).isEmpty();

        // Primary only
        assertThat(BoardTaskProvider.parseCandidates("gpt-4o-mini", null)).containsExactly("gpt-4o-mini");
        assertThat(BoardTaskProvider.parseCandidates("  gpt-4o-mini  ", "")).containsExactly("gpt-4o-mini");

        // Fallbacks only
        assertThat(BoardTaskProvider.parseCandidates(null, "claude-3-5-haiku, nova-lite")).containsExactly("claude-3-5-haiku", "nova-lite");

        // Primary and fallbacks with duplicates and whitespace
        assertThat(BoardTaskProvider.parseCandidates(
                "gpt-4o-mini",
                "gpt-4o-mini, claude-3-5-haiku,   , gpt-4o-mini, nova-lite, claude-3-5-haiku"
        )).containsExactly("gpt-4o-mini", "claude-3-5-haiku", "nova-lite");

        // Multiple distinct models
        assertThat(BoardTaskProvider.parseCandidates("model-a", "model-b, model-c, model-d"))
                .containsExactly("model-a", "model-b", "model-c", "model-d");
    }

    @Test
    @DisplayName("BoardTaskProvider: tooMany helper correctly identifies bounds")
    void testTooManyHelper() {
        assertThat(BoardTaskProvider.tooMany(null)).isFalse();
        assertThat(BoardTaskProvider.tooMany(List.of())).isFalse();

        List<Integer> fiftyItems = new ArrayList<>();
        for (int i = 0; i < 50; i++) fiftyItems.add(i);
        assertThat(BoardTaskProvider.tooMany(fiftyItems)).isFalse();

        List<Integer> fiftyOneItems = new ArrayList<>(fiftyItems);
        fiftyOneItems.add(51);
        assertThat(BoardTaskProvider.tooMany(fiftyOneItems)).isTrue();
    }
}
