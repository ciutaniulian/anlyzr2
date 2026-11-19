package dev.anlyzr.customdomain;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.customdomain.CustomDomainDtos.*;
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
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = dev.anlyzr.AnlyzrApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class CustomDomainRoutingTest {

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

    @BeforeEach
    void setUp() {
        String email = "domain.tester." + System.currentTimeMillis() + "@anlyzr.dev";
        testUser = new User();
        testUser.setName("Domain Tester");
        testUser.setEmail(email);
        testUser.setPassword(passwordEncoder.encode("password123"));
        testUser.setRole("founder");
        testUser = userRepository.save(testUser);

        jwtToken = "Bearer " + jwtUtil.generateToken(testUser.getId(), testUser.getEmail());

        // Create a project with landing page
        ProjectDraftReq draft = new ProjectDraftReq("Domain SaaS", "Growth Marketers", "b2b_saas");
        projectDto = projectService.createProject(testUser.getId(), draft);

        LandingPage page = new LandingPage();
        page.setProjectId(projectDto.id());
        page.setHypothesis("Early stage founders want rapid CNAME validation");
        page.setAudience("Growth Marketers");
        page.setHeadline("Test SaaS Headline");
        page.setSubheadline("Fastest validation in town");
        page.setValueProposition("Validate your startup in 24 hours");
        page.setCta("Join waitlist");
        page.setState("published");
        page.setSlug("test-saas-" + System.currentTimeMillis());
        page.setPublishedAt(Instant.now());
        landingPageRepository.save(page);
    }

    @Test
    @DisplayName("1. Add custom domain returns 201 Created with pending status and verification token")
    void testAddCustomDomain() throws Exception {
        String testDomain = "validate-" + System.currentTimeMillis() + ".brand.com";
        CreateCustomDomainRequest req = new CreateCustomDomainRequest(testDomain, null);

        mockMvc.perform(post("/api/projects/" + projectDto.id() + "/domains")
                        .header("Authorization", jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.domain").value(testDomain))
                .andExpect(jsonPath("$.verificationStatus").value("pending"))
                .andExpect(jsonPath("$.cnameTarget").value("domains.anlyzr.dev"))
                .andExpect(jsonPath("$.verificationToken").isNotEmpty());

        assertThat(customDomainRepository.existsByDomain(testDomain)).isTrue();
    }

    @Test
    @DisplayName("2. Simulate-verify keeps a distinct simulated status")
    void testSimulateVerifyDomain() throws Exception {
        String testDomain = "sim-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), null, testDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain = customDomainRepository.save(domain);

        mockMvc.perform(post("/api/projects/" + projectDto.id() + "/domains/" + domain.getId() + "/simulate-verify")
                        .header("Authorization", jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.domain").value(testDomain))
                .andExpect(jsonPath("$.verificationStatus").value("simulated"))
                .andExpect(jsonPath("$.simulated").value(true));

        CustomDomain updated = customDomainRepository.findById(domain.getId()).orElseThrow();
        assertThat(updated.getVerificationStatus()).isEqualTo("simulated");
        assertThat(updated.getVerifiedAt()).isNotNull();
    }

    @Test
    @DisplayName("3. Public request with unverified Host header returns 404 unlinked domain error")
    void testUnverifiedHostHeaderReturns404() throws Exception {
        String unverifiedHost = "unverified-" + System.currentTimeMillis() + ".brand.com";

        // Domain exists in DB but is pending
        CustomDomain domain = new CustomDomain(projectDto.id(), null, unverifiedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending");
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", unverifiedHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"))
                .andExpect(jsonPath("$.domain").value(unverifiedHost));
    }

    @Test
    @DisplayName("4. Public request with verified Host header resolves landing page")
    void testVerifiedHostHeaderResolvesLandingPage() throws Exception {
        String verifiedHost = "landing-" + System.currentTimeMillis() + ".brand.com";

        // Link landing page
        List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id());
        LandingPage page = pages.get(0);

        CustomDomain domain = new CustomDomain(projectDto.id(), page.getId(), verifiedHost);

        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", verifiedHost))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projectName").value(projectDto.name()))
                .andExpect(jsonPath("$.page.headline").value(page.getHeadline()));
    }

    @Test
    @DisplayName("5. Page view telemetry increments visitor count on verified custom domain")
    void testPageViewTracking() throws Exception {
        String verifiedHost = "views-" + System.currentTimeMillis() + ".brand.com";

        List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id());
        LandingPage page = pages.get(0);
        int initialViews = page.getVisitorCount();

        CustomDomain domain = new CustomDomain(projectDto.id(), page.getId(), verifiedHost);

        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(post("/api/public/custom-domain/view")
                        .header("Host", verifiedHost))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        LandingPage updatedPage = landingPageRepository.findById(page.getId()).orElseThrow();
        assertThat(updatedPage.getVisitorCount()).isEqualTo(initialViews + 1);
    }

    @Test
    @DisplayName("6. Conversion tracking records CTA submission without verifying an anonymous identity")
    void testConversionTrackingWithEvidenceAttribution() throws Exception {
        String verifiedHost = "convert-" + System.currentTimeMillis() + ".brand.com";

        List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id());
        LandingPage page = pages.get(0);
        int initialSignups = page.getSignupCount();
        int initialClicks = page.getCtaClickCount();

        CustomDomain domain = new CustomDomain(projectDto.id(), page.getId(), verifiedHost);

        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        String leadEmail = "lead." + System.currentTimeMillis() + "@acme.com";
        CustomDomainConversionReq conversionReq = new CustomDomainConversionReq(
                verifiedHost,
                leadEmail,
                "Jane Doe",
                "Join waitlist",
                "Interested in enterprise trial"
        );

        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", verifiedHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(conversionReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 1. Verify landing page counters incremented
        LandingPage updatedPage = landingPageRepository.findById(page.getId()).orElseThrow();
        assertThat(updatedPage.getCtaClickCount()).isEqualTo(initialClicks + 1);
        assertThat(updatedPage.getSignupCount()).isEqualTo(initialSignups + 1);

        // 2. Verify PublicCtaSubmission stored with customDomain attribution
        List<PublicCtaSubmission> submissions = ctaSubmissionRepository.findByPageId(page.getId());
        Optional<PublicCtaSubmission> leadSub = submissions.stream()
                .filter(s -> leadEmail.equals(s.getEmail()))
                .findFirst();
        assertThat(leadSub).isPresent();
        assertThat(leadSub.get().getCustomDomain()).isEqualTo(verifiedHost);
        assertThat(leadSub.get().getAction()).isEqualTo("Join waitlist");

        // 3. Verify genuine evidence attribution in evidence ledger
        List<Source> sources = sourceRepository.findByProjectIdOrderByCapturedAtDesc(projectDto.id());
        Optional<Source> domainSource = sources.stream()
                .filter(s -> ("https://" + verifiedHost).equals(s.getUrl()))
                .findFirst();
        assertThat(domainSource).isPresent();
        assertThat(domainSource.get().getType()).isEqualTo("analytics_event");
        assertThat(domainSource.get().getPublisher()).contains(verifiedHost);
        assertThat(domainSource.get().getNote()).doesNotContain(leadEmail);

        List<Evidence> evidenceList = evidenceRepository.findByProjectId(projectDto.id());
        Optional<Evidence> domainEvidence = evidenceList.stream()
                .filter(e -> "demand".equals(e.getDimension()) && domainSource.get().getId().equals(e.getSourceId()))
                .findFirst();
        assertThat(domainEvidence).isPresent();
        assertThat(domainEvidence.get().getStatus()).isEqualTo("user_supplied");
        assertThat(domainEvidence.get().getEvidenceKind()).isEqualTo("assumption");
        assertThat(domainEvidence.get().getSummary()).contains(verifiedHost).doesNotContain(leadEmail);

        // 4. Verify project confidence recalculated
        Project updatedProject = projectRepository.findById(projectDto.id()).orElseThrow();
        assertThat(updatedProject.getConfidence()).isGreaterThan(0);
    }

    @Test
    @DisplayName("Draft pages reject public slug and custom-domain reads and telemetry")
    void draftPageIsNotPublicOrWritable() throws Exception {
        LandingPage page = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id()).get(0);
        page.setState("draft");
        landingPageRepository.save(page);
        String host = "draft-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), page.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);
        int views = page.getVisitorCount();
        int clicks = page.getCtaClickCount();
        int submissions = ctaSubmissionRepository.findByPageId(page.getId()).size();

        mockMvc.perform(get("/api/public/v/" + page.getSlug())).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/public/v/" + page.getSlug() + "/view")).andExpect(status().isNotFound());
        mockMvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"buyer@example.org\",\"action\":\"signup\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/public/custom-domain/resolve").header("Host", host))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/public/custom-domain/view").header("Host", host))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/public/custom-domain/conversion").header("Host", host)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"buyer@example.org\",\"action\":\"signup\"}"))
                .andExpect(status().isNotFound());

        LandingPage reloaded = landingPageRepository.findById(page.getId()).orElseThrow();
        assertThat(reloaded.getVisitorCount()).isEqualTo(views);
        assertThat(reloaded.getCtaClickCount()).isEqualTo(clicks);
        assertThat(ctaSubmissionRepository.findByPageId(page.getId())).hasSize(submissions);
    }

    @Test
    @DisplayName("Public slug CTA stores unverified assumption provenance")
    void slugCtaDoesNotCreateVerifiedBuyerEvidence() throws Exception {
        LandingPage page = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id()).get(0);
        mockMvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"self.reported@example.org\",\"action\":\"signup\"}"))
                .andExpect(status().isOk());

        assertThat(ctaSubmissionRepository.findByPageId(page.getId())).anyMatch(s ->
                "self.reported@example.org".equals(s.getEmail()));
        assertThat(sourceRepository.findByProjectIdOrderByCapturedAtDesc(projectDto.id()))
                .filteredOn(s -> ("/v/" + page.getSlug()).equals(s.getUrl()))
                .isNotEmpty()
                .allMatch(s -> "user_supplied".equals(s.getStatus()));
        assertThat(evidenceRepository.findByProjectId(projectDto.id()))
                .filteredOn(e -> "demand".equals(e.getDimension()))
                .isNotEmpty()
                .allMatch(e -> "user_supplied".equals(e.getStatus()) &&
                        "assumption".equals(e.getEvidenceKind()));
    }

    @Test
    @DisplayName("Malformed public CTA email does not count as signup or create evidence")
    void malformedCtaEmailIsRejectedWithoutMutation() throws Exception {
        LandingPage page = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id()).get(0);
        String host = "bad-email-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), page.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);
        int clicks = page.getCtaClickCount();
        int signups = page.getSignupCount();
        int submissions = ctaSubmissionRepository.findByPageId(page.getId()).size();
        int evidence = evidenceRepository.findByProjectId(projectDto.id()).size();

        mockMvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"not-an-email\",\"action\":\"signup\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/public/custom-domain/conversion").header("Host", host)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"buyer@@example.org\",\"action\":\"signup\"}"))
                .andExpect(status().isBadRequest());

        LandingPage reloaded = landingPageRepository.findById(page.getId()).orElseThrow();
        assertThat(reloaded.getCtaClickCount()).isEqualTo(clicks);
        assertThat(reloaded.getSignupCount()).isEqualTo(signups);
        assertThat(ctaSubmissionRepository.findByPageId(page.getId())).hasSize(submissions);
        assertThat(evidenceRepository.findByProjectId(projectDto.id())).hasSize(evidence);
    }

    @Test
    @DisplayName("7. Non-public endpoints requested on a custom domain are blocked with 404")
    void testNonPublicEndpointsBlockedOnCustomDomain() throws Exception {
        String verifiedHost = "secure-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), null, verifiedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        // Attempting to invoke internal /api/projects via custom domain must be blocked
        mockMvc.perform(get("/api/projects")
                        .header("Host", verifiedHost)
                        .header("Authorization", jwtToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Endpoint not accessible on custom domain"));
    }

    @Test
    @DisplayName("8. System hosts and port numbers in Host header are properly handled")
    void testSystemHostsAndPortStripping() throws Exception {
        // System host localhost:8080 passes through without 404 unlinked error
        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", "localhost:8080"))
                .andExpect(status().isNotFound()); // 404 because no domain was resolved, NOT "unlinked custom domain" error

        // External host with port number matches verified domain
        String verifiedHost = "port-test-" + System.currentTimeMillis() + ".brand.com";
        List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectDto.id());
        CustomDomain domain = new CustomDomain(projectDto.id(), pages.get(0).getId(), verifiedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", verifiedHost + ":8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projectName").value(projectDto.name()));
    }

    @Test
    @DisplayName("9. Unlinked Host header with JSON special characters is safely serialized via Jackson ObjectMapper")
    void testUnlinkedHostHeaderJsonEscaping() throws Exception {
        String maliciousHost = "evil\"inject.brand.com";

        String responseBody = mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", maliciousHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"))
                .andExpect(jsonPath("$.domain").value(maliciousHost))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(objectMapper.readTree(responseBody).path("domain").asText()).isEqualTo(maliciousHost);
    }
}
