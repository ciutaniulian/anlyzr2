package dev.anlyzr.customdomain;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainConversionReq;
import dev.anlyzr.api.customdomain.CustomDomainService;
import dev.anlyzr.api.customdomain.DnsVerificationService;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = dev.anlyzr.AnlyzrApplication.class)
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class CustomDomainAdversarialProbeTest {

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
    private LandingPageRepository landingPageRepository;

    @Autowired
    private CustomDomainRepository customDomainRepository;

    @Autowired
    private CustomDomainService customDomainService;

    private User testUser;
    private String jwtToken;
    private BusinessProjectDto projectDto;
    private LandingPage landingPage;

    @BeforeEach
    void setUp() {
        String email = "probe." + System.currentTimeMillis() + "@anlyzr.dev";
        testUser = new User();
        testUser.setName("Adversarial Challenger Probe");
        testUser.setEmail(email);
        testUser.setPassword(passwordEncoder.encode("password123"));
        testUser.setRole("founder");
        testUser = userRepository.save(testUser);

        jwtToken = "Bearer " + jwtUtil.generateToken(testUser.getId(), testUser.getEmail());

        ProjectDraftReq draft = new ProjectDraftReq("Adversarial Venture", "Security Auditors", "cybersecurity");
        projectDto = projectService.createProject(testUser.getId(), draft);

        landingPage = new LandingPage();
        landingPage.setProjectId(projectDto.id());
        landingPage.setHypothesis("Adversarial probes expose routing vulnerabilities");
        landingPage.setAudience("Security Engineers");
        landingPage.setHeadline("Security Validation Engine");
        landingPage.setSubheadline("Rigorous zero-trust routing tests");
        landingPage.setValueProposition("Bulletproof custom domain routing");
        landingPage.setCta("Run Security Audit");
        landingPage.setState("published");
        landingPage.setSlug("sec-audit-" + System.currentTimeMillis());
        landingPage.setPublishedAt(Instant.now());
        landingPage = landingPageRepository.save(landingPage);
    }

    // =========================================================================
    // FOCUS AREA 1: Port Stripping on Host Headers & Case Normalization
    // =========================================================================

    @Test
    @DisplayName("ADV-1.1: Host header with port 8080 resolves verified custom domain")
    void testHostWithPort8080() throws Exception {
        String host = "port8080-" + System.currentTimeMillis() + ".adversary.org";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", host + ":8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-1.2: Host header with port 443 resolves verified custom domain")
    void testHostWithPort443() throws Exception {
        String host = "port443-" + System.currentTimeMillis() + ".adversary.org";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", host + ":443"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-1.3: Host header with uppercase hostname resolves correctly")
    void testHostUppercase() throws Exception {
        String host = "upper-" + System.currentTimeMillis() + ".adversary.org";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", host.toUpperCase()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-1.4: Host header with uppercase AND port (e.g. VALIDATE.MYBRAND.COM:8080)")
    void testHostUppercaseAndPort() throws Exception {
        String host = "upper-port-" + System.currentTimeMillis() + ".adversary.org";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", host.toUpperCase() + ":8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-1.5: Host header with surrounding whitespace is cleanly trimmed")
    void testHostWithSurroundingWhitespace() throws Exception {
        String host = "ws-" + System.currentTimeMillis() + ".adversary.org";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        domain.setVerifiedAt(Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", "   " + host + ":8080   "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-1.6: Domain registration normalizes protocols, uppercase, and ports")
    void testDomainRegistrationNormalization() {
        String raw1 = "https://MY-STARTUP.COM:8080/landing/";
        String norm1 = customDomainService.normalizeDomain(raw1);
        assertThat(norm1).isEqualTo("my-startup.com");

        String raw2 = "  HTTP://Validate.Brand.Org:443  ";
        String norm2 = customDomainService.normalizeDomain(raw2);
        assertThat(norm2).isEqualTo("validate.brand.org");

        // System domains must be rejected
        assertThatThrownBy(() -> customDomainService.normalizeDomain("localhost"))
                .hasMessageContaining("System domain");
        assertThatThrownBy(() -> customDomainService.normalizeDomain("api.anlyzr.dev"))
                .hasMessageContaining("System domain");
        assertThatThrownBy(() -> customDomainService.normalizeDomain("tenant.anlyzr.dev"))
                .hasMessageContaining("System domain");
    }

    // =========================================================================
    // FOCUS AREA 2: Unverified & Unlinked Domain 404 Isolation
    // =========================================================================

    @Test
    @DisplayName("ADV-2.1: Non-existent domain returns 404 unlinked with zero data exposure")
    void testNonExistentDomainIsolation() throws Exception {
        String randomHost = "ghost-" + System.currentTimeMillis() + ".unknown-domain.com";

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", randomHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"))
                .andExpect(jsonPath("$.domain").value(randomHost))
                .andExpect(jsonPath("$.error").value("Domain is not connected to an active Anlyzr landing page"))
                .andExpect(jsonPath("$.projectName").doesNotExist())
                .andExpect(jsonPath("$.page").doesNotExist());
    }

    @Test
    @DisplayName("ADV-2.2: Pending domain returns 404 unlinked and shields unpublished/pending content")
    void testPendingDomainIsolation() throws Exception {
        String pendingHost = "pending-iso-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), pendingHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending");
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", pendingHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"))
                .andExpect(jsonPath("$.projectName").doesNotExist());
    }

    @Test
    @DisplayName("ADV-2.3: Failed verification domain returns 404 unlinked and shields content")
    void testFailedDomainIsolation() throws Exception {
        String failedHost = "failed-iso-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), failedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("failed");
        domain.setErrorMessage("CNAME mismatch");
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", failedHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"));
    }

    @Test
    @DisplayName("ADV-2.4: Revoked domain returns 404 unlinked and shields content")
    void testRevokedDomainIsolation() throws Exception {
        String revokedHost = "revoked-iso-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), revokedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("revoked");
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", revokedHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"));
    }

    @Test
    @DisplayName("ADV-2.5: Telemetry view and conversion blocked on unverified domain")
    void testTelemetryBlockedOnUnverifiedDomain() throws Exception {
        String unverifiedHost = "telem-block-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), unverifiedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending");
        customDomainRepository.save(domain);

        // View telemetry blocked
        mockMvc.perform(post("/api/public/custom-domain/view")
                        .header("Host", unverifiedHost))
                .andExpect(status().isNotFound());

        // Conversion telemetry blocked
        CustomDomainConversionReq convReq = new CustomDomainConversionReq(
                unverifiedHost,
                "attacker@fake.com",
                "Attacker",
                "Join",
                null
        );
        mockMvc.perform(post("/api/public/custom-domain/conversion")
                        .header("Host", unverifiedHost)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(convReq)))
                .andExpect(status().isNotFound());
    }

    // =========================================================================
    // FOCUS AREA 3: Custom Domain Access Restrictions (Endpoint Shielding)
    // =========================================================================

    @Test
    @DisplayName("ADV-3.1: Access to /api/projects is blocked over custom domain")
    void testProjectsEndpointBlockedOnCustomDomain() throws Exception {
        String host = "shield-proj-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/projects")
                        .header("Host", host)
                        .header("Authorization", jwtToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Endpoint not accessible on custom domain"));
    }

    @Test
    @DisplayName("ADV-3.2: Access to /api/auth endpoints is blocked over custom domain")
    void testAuthEndpointBlockedOnCustomDomain() throws Exception {
        String host = "shield-auth-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(post("/api/auth/login")
                        .header("Host", host)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"test@test.com\",\"password\":\"pass\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Endpoint not accessible on custom domain"));
    }

    @Test
    @DisplayName("ADV-3.3: Access to /api/mcp endpoints is blocked over custom domain")
    void testMcpEndpointBlockedOnCustomDomain() throws Exception {
        String host = "shield-mcp-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/api/mcp/sse")
                        .header("Host", host)
                        .header("Authorization", jwtToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Endpoint not accessible on custom domain"));
    }

    @Test
    @DisplayName("ADV-3.4: Access to /h2-console is blocked over custom domain")
    void testH2ConsoleBlockedOnCustomDomain() throws Exception {
        String host = "shield-h2-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/h2-console")
                        .header("Host", host))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("Endpoint not accessible on custom domain"));
    }

    @Test
    @DisplayName("ADV-3.5: Root / request is forwarded internally to public landing page")
    void testRootPathForwarding() throws Exception {
        String host = "root-forward-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        mockMvc.perform(get("/")
                        .header("Host", host))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/api/public/custom-domain/resolve"));
    }

    @Test
    @DisplayName("ADV-3.6: Adversarial Path Traversal evasion attempt (/api/public/../projects)")
    void testPathTraversalEvasionAttempt() throws Exception {
        String host = "traversal-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        customDomainRepository.save(domain);

        try {
            mockMvc.perform(get("/api/public/../projects")
                            .header("Host", host)
                            .header("Authorization", jwtToken))
                    .andExpect(result -> {
                        int status = result.getResponse().getStatus();
                        assertThat(status).isIn(400, 404);
                    });
        } catch (Exception e) {
            assertThat(e.getMessage()).containsIgnoringCase("rejected");
        }
    }

    // =========================================================================
    // FOCUS AREA 4: JNDI DNS Query Behavior & Dev Mode Simulate-Verify
    // =========================================================================

    @Test
    @DisplayName("ADV-4.1: DNS target trailing dot normalization and case insensitivity")
    void testDnsNormalizationLogic() {
        CustomDomain domain = new CustomDomain("proj-1", "page-1", "test.example.com");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationToken("tok_12345");

        DnsVerificationService mockDnsTrailingDot = new DnsVerificationService("domains.anlyzr.dev", "") {
            @Override
            protected String lookupCname(String host) {
                return "DOMAINS.ANLYZR.DEV.";
            }
        };

        boolean result = mockDnsTrailingDot.verify(domain);
        assertThat(result).isTrue();
        assertThat(domain.getVerificationStatus()).isEqualTo("pending_activation");
        assertThat(domain.getErrorMessage()).contains("HTTPS certificate and routing activation");
        assertThat(domain.getVerifiedAt()).isNull();
    }

    @Test
    @DisplayName("ADV-4.1b: DNS recheck keeps an already activated HTTPS route live")
    void testDnsRecheckPreservesActivatedRoute() {
        CustomDomain domain = new CustomDomain("proj-1", "page-1", "test.example.com");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:us-east-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:us-east-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        DnsVerificationService matchingDns = new DnsVerificationService("domains.anlyzr.dev", "") {
            @Override
            protected String lookupCname(String host) { return "domains.anlyzr.dev."; }
        };

        assertThat(matchingDns.verify(domain)).isTrue();
        assertThat(domain.isVerified()).isTrue();
        assertThat(domain.getErrorMessage()).isNull();
    }

    @Test
    @DisplayName("ADV-4.2: DNS CNAME mismatch correctly transitions to failed")
    void testDnsCnameMismatch() {
        CustomDomain domain = new CustomDomain("proj-1", "page-1", "test.example.com");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationToken("tok_12345");

        DnsVerificationService mockDnsMismatch = new DnsVerificationService("domains.anlyzr.dev", "") {
            @Override
            protected String lookupCname(String host) {
                return "wrong-target.other-cloud.com.";
            }
        };

        boolean result = mockDnsMismatch.verify(domain);
        assertThat(result).isFalse();
        assertThat(domain.getVerificationStatus()).isEqualTo("failed");
        assertThat(domain.getErrorMessage()).contains("instead of domains.anlyzr.dev");
    }

    @Test
    @DisplayName("ADV-4.3: DNS TXT challenge fallback when CNAME is absent")
    void testDnsTxtFallbackSuccess() {
        CustomDomain domain = new CustomDomain("proj-1", "page-1", "test.example.com");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationToken("challenge_token_abc123");

        DnsVerificationService mockDnsTxt = new DnsVerificationService("domains.anlyzr.dev", "") {
            @Override
            protected String lookupCname(String host) {
                return null;
            }

            @Override
            protected String lookupTxt(String host) {
                return "\"challenge_token_abc123\"";
            }
        };

        boolean result = mockDnsTxt.verify(domain);
        assertThat(result).isTrue();
        assertThat(domain.getVerificationStatus()).isEqualTo("pending_activation");
        assertThat(domain.getErrorMessage()).contains("HTTPS certificate and routing activation");
    }

    @Test
    @DisplayName("ADV-4.4: DNS TXT challenge fallback fails when token does not match")
    void testDnsTxtFallbackMismatch() {
        CustomDomain domain = new CustomDomain("proj-1", "page-1", "test.example.com");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationToken("correct_token");

        DnsVerificationService mockDnsTxtMismatch = new DnsVerificationService("domains.anlyzr.dev", "") {
            @Override
            protected String lookupCname(String host) {
                return null;
            }

            @Override
            protected String lookupTxt(String host) {
                return "\"wrong_token\"";
            }
        };

        boolean result = mockDnsTxtMismatch.verify(domain);
        assertThat(result).isFalse();
        assertThat(domain.getVerificationStatus()).isEqualTo("failed");
        assertThat(domain.getErrorMessage()).contains("No CNAME record pointing to");
    }

    @Test
    @DisplayName("ADV-4.5: Dev mode simulate-verify records distinct simulated provenance")
    void testDevModeSimulateVerify() throws Exception {
        String devDomain = "dev-sim-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), devDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain = customDomainRepository.save(domain);

        mockMvc.perform(post("/api/projects/" + projectDto.id() + "/domains/" + domain.getId() + "/simulate-verify")
                        .header("Authorization", jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationStatus").value("simulated"))
                .andExpect(jsonPath("$.simulated").value(true))
                .andExpect(jsonPath("$.verifiedAt").isNotEmpty());

        CustomDomain reloaded = customDomainRepository.findById(domain.getId()).orElseThrow();
        assertThat(reloaded.getVerificationStatus()).isEqualTo("simulated");
        assertThat(reloaded.getVerifiedAt()).isNotNull();

        mockMvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", devDomain))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value(landingPage.getHeadline()));
    }

    @Test
    @DisplayName("ADV-4.6: Simulate-verify protected against IDOR by other users")
    void testSimulateVerifyIdorProtection() throws Exception {
        User attacker = new User();
        attacker.setName("Attacker");
        attacker.setEmail("attacker." + System.currentTimeMillis() + "@evil.com");
        attacker.setPassword(passwordEncoder.encode("password123"));
        attacker.setRole("founder");
        attacker = userRepository.save(attacker);
        String attackerToken = "Bearer " + jwtUtil.generateToken(attacker.getId(), attacker.getEmail());

        String targetDomain = "target-" + System.currentTimeMillis() + ".brand.com";
        CustomDomain domain = new CustomDomain(projectDto.id(), landingPage.getId(), targetDomain);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain = customDomainRepository.save(domain);

        mockMvc.perform(post("/api/projects/" + projectDto.id() + "/domains/" + domain.getId() + "/simulate-verify")
                        .header("Authorization", attackerToken))
                .andExpect(status().isNotFound());

        CustomDomain reloaded = customDomainRepository.findById(domain.getId()).orElseThrow();
        assertThat(reloaded.getVerificationStatus()).isEqualTo("pending");
    }
}
