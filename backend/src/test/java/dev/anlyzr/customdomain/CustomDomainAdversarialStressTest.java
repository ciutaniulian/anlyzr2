package dev.anlyzr.customdomain;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainConversionReq;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmission;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = dev.anlyzr.AnlyzrApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class CustomDomainAdversarialStressTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private ProjectService projectService;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private LandingPageRepository landingPageRepository;

    @Autowired
    private CustomDomainRepository customDomainRepository;

    @Autowired
    private PublicCtaSubmissionRepository ctaSubmissionRepository;

    @Autowired
    private SourceRepository sourceRepository;

    @Autowired
    private ClaimRepository claimRepository;

    @Autowired
    private EvidenceRepository evidenceRepository;

    private User testUser;
    private String jwtToken;
    private BusinessProjectDto projectDto;
    private LandingPage landingPage;

    @BeforeEach
    void setUp() {
        String email = "adversary." + System.currentTimeMillis() + "@anlyzr.dev";
        testUser = new User();
        testUser.setName("Adversary Challenger");
        testUser.setEmail(email);
        testUser.setPassword(passwordEncoder.encode("password123"));
        testUser.setRole("founder");
        testUser = userRepository.save(testUser);

        jwtToken = "Bearer " + jwtUtil.generateToken(testUser.getId(), testUser.getEmail());

        ProjectDraftReq draft = new ProjectDraftReq("Stress Test Venture", "Tech Founders", "developer_tool");
        projectDto = projectService.createProject(testUser.getId(), draft);

        landingPage = new LandingPage();
        landingPage.setProjectId(projectDto.id());
        landingPage.setHypothesis("Developers will pay for instant API mocks");
        landingPage.setAudience("Backend Engineers");
        landingPage.setHeadline("Instant API Mocks");
        landingPage.setSubheadline("Ship frontend before backend is ready");
        landingPage.setValueProposition("Save 10 hours per week per dev");
        landingPage.setCta("Get Early Access");
        landingPage.setState("published");
        landingPage.setSlug("api-mocks-" + System.currentTimeMillis());
        landingPage.setPublishedAt(Instant.now());
        landingPage = landingPageRepository.save(landingPage);
    }

    @Test
    @DisplayName("STRESS-1: Multiple consecutive conversions on the same custom domain (Tests uq_sources_project_url invariant)")
    void testMultipleConversionsOnSameDomain() throws Exception {
        String verifiedDomain = "stress-multi-" + System.currentTimeMillis() + ".example-corp.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), verifiedDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        // First conversion
        String lead1 = "lead1." + System.currentTimeMillis() + "@client.org";
        CustomDomainConversionReq req1 = new CustomDomainConversionReq(
                verifiedDomain,
                lead1,
                "Alice",
                "Get Early Access",
                "Needs SOC2"
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Second conversion on the EXACT same custom domain
        String lead2 = "lead2." + System.currentTimeMillis() + "@client.org";
        CustomDomainConversionReq req2 = new CustomDomainConversionReq(
                verifiedDomain,
                lead2,
                "Bob",
                "Get Early Access",
                "Team of 20"
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Third conversion
        String lead3 = "lead3." + System.currentTimeMillis() + "@client.org";
        CustomDomainConversionReq req3 = new CustomDomainConversionReq(
                verifiedDomain,
                lead3,
                "Charlie",
                "Get Early Access",
                "Immediate budget"
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req3)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Verify Landing Page Counters
        LandingPage updatedPage = landingPageRepository.findById(landingPage.getId()).orElseThrow();
        assertThat(updatedPage.getCtaClickCount()).isEqualTo(3);
        assertThat(updatedPage.getSignupCount()).isEqualTo(3);

        // Verify PublicCtaSubmissions recorded
        List<PublicCtaSubmission> submissions = ctaSubmissionRepository.findByPageId(landingPage.getId());
        assertThat(submissions).hasSize(3);
        assertThat(submissions).allMatch(s -> verifiedDomain.equals(s.getCustomDomain()));

        // Check Evidence Ledger
        List<Evidence> evidenceList = evidenceRepository.findByProjectId(projectDto.id());
        assertThat(evidenceList).hasSize(3);
        assertThat(evidenceList).allMatch(e -> "demand".equals(e.getDimension()));

        // Verify single Source deduplication under Flyway V6 (uq_sources_project_url)
        List<Source> sources = sourceRepository.findByProjectIdOrderByCapturedAtDesc(projectDto.id());
        assertThat(sources).hasSize(1);
        Source canonicalSource = sources.get(0);
        assertThat(canonicalSource.getUrl()).isEqualTo("https://" + verifiedDomain);
        assertThat(canonicalSource.getType()).isEqualTo("analytics_event");

        // Verify all 3 evidence records cleanly reference the single canonical Source
        assertThat(evidenceList).allMatch(e -> canonicalSource.getId().equals(e.getSourceId()));

        // Verify Claims: 3 claims generated
        List<Claim> claims = claimRepository.findByProjectId(projectDto.id());
        assertThat(claims).hasSize(3);
    }

    @Test
    @DisplayName("STRESS-2: Anonymous CTA click (no email) increments ctaClickCount but not signupCount or Evidence")
    void testAnonymousCtaClickTelemetry() throws Exception {
        String verifiedDomain = "anon-" + System.currentTimeMillis() + ".example-corp.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), verifiedDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        CustomDomainConversionReq anonReq = new CustomDomainConversionReq(
                verifiedDomain,
                null, // No email
                null,
                "Explore Sandbox",
                null
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(anonReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        LandingPage updatedPage = landingPageRepository.findById(landingPage.getId()).orElseThrow();
        assertThat(updatedPage.getCtaClickCount()).isEqualTo(1);
        assertThat(updatedPage.getSignupCount()).isEqualTo(0);

        List<PublicCtaSubmission> submissions = ctaSubmissionRepository.findByPageId(landingPage.getId());
        assertThat(submissions).hasSize(1);
        assertThat(submissions.get(0).getEmail()).isNull();
        assertThat(submissions.get(0).getCustomDomain()).isEqualTo(verifiedDomain);

        // Should NOT create Evidence or Source for anonymous clicks without intent
        List<Evidence> evidenceList = evidenceRepository.findByProjectId(projectDto.id());
        assertThat(evidenceList).isEmpty();
    }

    @Test
    @DisplayName("STRESS-3: Host header case insensitivity and port stripping on all public endpoints")
    void testHostCaseAndPortHandling() throws Exception {
        String baseDomain = "case-port-" + System.currentTimeMillis() + ".example-corp.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), baseDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        // Uppercase with port
        String upperWithPort = baseDomain.toUpperCase() + ":9443";

        // 1. Resolve
        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", upperWithPort))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));

        // 2. View telemetry
        mockMvc.perform(post("/api/public/custom-domain/view")
                        .header("Host", upperWithPort))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        LandingPage pageAfterView = landingPageRepository.findById(landingPage.getId()).orElseThrow();
        assertThat(pageAfterView.getVisitorCount()).isEqualTo(1);

        // 3. Conversion telemetry
        CustomDomainConversionReq convReq = new CustomDomainConversionReq(
                upperWithPort,
                "case.tester@corp.com",
                "Case Tester",
                "Get Early Access",
                "None"
        );
        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", upperWithPort)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(convReq)))
                .andExpect(status().isOk());

        LandingPage pageAfterConv = landingPageRepository.findById(landingPage.getId()).orElseThrow();
        assertThat(pageAfterConv.getSignupCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("STRESS-4: Unverified custom domain rejects public conversion with 404")
    void testUnverifiedDomainRejectsConversion() throws Exception {
        String pendingDomain = "pending-" + System.currentTimeMillis() + ".example-corp.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), pendingDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending"); // NOT verified
        customDomainRepository.save(domain);

        CustomDomainConversionReq req = new CustomDomainConversionReq(
                pendingDomain,
                "intruder@corp.com",
                "Intruder",
                "Click",
                null
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", pendingDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("STRESS-5: Cross-project custom domain isolation (IDOR protection)")
    void testCrossProjectCustomDomainIsolation() throws Exception {
        // Create second user and project
        User user2 = new User();
        user2.setName("Second Founder");
        user2.setEmail("second." + System.currentTimeMillis() + "@anlyzr.dev");
        user2.setPassword(passwordEncoder.encode("password123"));
        user2.setRole("founder");
        user2 = userRepository.save(user2);

        String user2Token = "Bearer " + jwtUtil.generateToken(user2.getId(), user2.getEmail());
        ProjectDraftReq draft2 = new ProjectDraftReq("Project 2", "Target 2", "b2b_saas");
        BusinessProjectDto project2 = projectService.createProject(user2.getId(), draft2);

        // User 1 creates a domain
        String sharedDomain = "domain-" + System.currentTimeMillis() + ".brand.com";
        CreateCustomDomainRequest req = new CreateCustomDomainRequest(sharedDomain, null);
        mockMvc.perform(post("/api/projects/" + projectDto.id() + "/domains")
                        .header("Authorization", jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated());

        // User 2 attempts to register the same domain on project 2 -> must return 409 CONFLICT
        mockMvc.perform(post("/api/projects/" + project2.id() + "/domains")
                        .header("Authorization", user2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isConflict());

        // User 2 attempts to delete User 1's domain via project 2 endpoint -> must return 404
        CustomDomain created = customDomainRepository.findByDomain(sharedDomain).orElseThrow();
        mockMvc.perform(delete("/api/projects/" + project2.id() + "/domains/" + created.getId())
                        .header("Authorization", user2Token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("STRESS-6: Evidence Ledger Invariant - Non-synthetic genuine URL, Demand dimension, and verdict update")
    void testEvidenceLedgerInvariants() throws Exception {
        String verifiedDomain = "ledger-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), verifiedDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        Project initialProject = projectRepository.findById(projectDto.id()).orElseThrow();
        int initialConfidence = initialProject.getConfidence();

        CustomDomainConversionReq convReq = new CustomDomainConversionReq(
                verifiedDomain,
                "verified.buyer@enterprise.com",
                "VP Procurement",
                "Join waitlist",
                "Ready to buy"
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedDomain)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(convReq)))
                .andExpect(status().isOk());

        // Check Source Invariants
        List<Source> sources = sourceRepository.findByProjectIdOrderByCapturedAtDesc(projectDto.id());
        Source domainSource = sources.stream()
                .filter(s -> ("https://" + verifiedDomain).equals(s.getUrl()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Source not found with genuine URL"));

        assertThat(domainSource.getUrl()).isEqualTo("https://" + verifiedDomain);
        assertThat(domainSource.getType()).isEqualTo("analytics_event");
        assertThat(domainSource.getStatus()).isEqualTo("user_supplied");
        assertThat(domainSource.getPublisher()).isEqualTo("Custom Domain (" + verifiedDomain + ")");

        // Check Claim Invariants
        List<Claim> claims = claimRepository.findByProjectId(projectDto.id());
        Claim demandClaim = claims.stream()
                .filter(c -> "demand".equals(c.getAssumptionType()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Claim not found for demand dimension"));
        assertThat(demandClaim.getStatus()).isEqualTo("user_supplied");
        assertThat(demandClaim.getConfidence()).isZero();

        // Check Evidence Invariants
        List<Evidence> evidenceList = evidenceRepository.findByProjectId(projectDto.id());
        Evidence demandEvidence = evidenceList.stream()
                .filter(e -> "demand".equals(e.getDimension()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Evidence not found for demand dimension"));
        assertThat(demandEvidence.getStatus()).isEqualTo("user_supplied");
        assertThat(demandEvidence.getEvidenceKind()).isEqualTo("assumption");
        assertThat(demandEvidence.getStrength()).isEqualTo("weak");
        assertThat(demandEvidence.getSourceId()).isEqualTo(domainSource.getId());
        assertThat(demandEvidence.getClaimId()).isEqualTo(demandClaim.getId());
        assertThat(demandEvidence.getSummary()).doesNotContain("verified.buyer@enterprise.com");
        assertThat(demandEvidence.getSummary()).contains(verifiedDomain);

        // Check Project Verdict / Confidence recalculation
        Project updatedProject = projectRepository.findById(projectDto.id()).orElseThrow();
        assertThat(updatedProject.getConfidence()).isGreaterThanOrEqualTo(initialConfidence);
        assertThat(updatedProject.getRecommendedDecision()).isNotNull();
    }
}
