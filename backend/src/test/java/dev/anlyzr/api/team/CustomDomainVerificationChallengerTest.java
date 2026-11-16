package dev.anlyzr.api.team;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.customdomain.CustomDomainService;
import dev.anlyzr.api.customdomain.DnsVerificationService;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Adversarial Challenger suite targeting Custom Domain Verification endpoints
 * and Multi-Tenant Security Isolation:
 *
 * 1. POST /api/projects/{projectId}/domains/{domainId}/verify
 *    - PROJECT_READ vs PROJECT_WRITE enforcement
 *    - Owner, member, observer, and outsider role boundaries
 *    - In-progress provisioning conflict state guard
 * 2. POST /api/projects/{projectId}/domains/{domainId}/simulate-verify
 *    - PROJECT_READ vs PROJECT_WRITE enforcement
 *    - Simulated flag and status assertions
 * 3. Cross-Project Domain Access & Multi-Tenant Isolation
 *    - Domain belonging to Project A accessed/verified via Project B URL
 *    - Dual-project member boundary checks
 *    - Cross-project collision and landing page hijacking guards
 */
@SpringBootTest(properties = {
        "anlyzr.board.rate-limit.max-starts=1000",
        "anlyzr.research.rate-limit.max-requests=1000",
        "anlyzr.domains.simulation.enabled=true"
})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
public class CustomDomainVerificationChallengerTest {

    @Autowired private MockMvc http;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private TeamService teams;
    @Autowired private TeamMembershipRepository memberships;
    @Autowired private UserRepository users;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private ProjectRepository projects;
    @Autowired private ProjectService projectService;
    @Autowired private CustomDomainService customDomainService;
    @Autowired private CustomDomainRepository customDomains;
    @Autowired private LandingPageRepository pages;
    @Autowired private JwtUtil jwt;

    @MockBean private EmailService email;
    @MockBean private DnsVerificationService dnsVerificationService;

    private User ownerA;
    private User observerA;
    private User writerA;
    private User ownerB;
    private User writerB;
    private User outsider;
    private User dualMember;

    private Project projectA;
    private Project projectB;

    private LandingPage pageA;
    private LandingPage pageB;

    private CustomDomain domainA;
    private CustomDomain domainB;

    private String ownerABearer;
    private String observerABearer;
    private String writerABearer;
    private String ownerBBearer;
    private String writerBBearer;
    private String outsiderBearer;
    private String dualMemberBearer;

    @BeforeEach
    void setUp() {
        when(dnsVerificationService.cnameTarget()).thenReturn("domains.anlyzr.dev");
        when(dnsVerificationService.verify(any(CustomDomain.class))).thenAnswer(inv -> {
            CustomDomain d = inv.getArgument(0);
            d.setVerificationStatus("pending_activation");
            return true;
        });

        // Workspace A
        ownerA = createUser("ownerA." + UUID.randomUUID() + "@example.test");
        teamPlan(ownerA);
        observerA = createUser("observerA." + UUID.randomUUID() + "@example.test");
        var observerRoleA = teams.saveRole(ownerA.getId(), ownerA.getId(), null, "Observer", Set.of(TeamPermission.PROJECT_READ));
        membership(ownerA, observerA, observerRoleA.id());
        writerA = createUser("writerA." + UUID.randomUUID() + "@example.test");
        membership(ownerA, writerA, "member");

        projectA = createProject(ownerA, "Project Alpha");
        pageA = createLandingPage(projectA, "Landing Alpha");
        domainA = createDomain(projectA, pageA, "alpha-" + UUID.randomUUID().toString().substring(0, 8) + ".customer.test");

        // Workspace B
        ownerB = createUser("ownerB." + UUID.randomUUID() + "@example.test");
        teamPlan(ownerB);
        writerB = createUser("writerB." + UUID.randomUUID() + "@example.test");
        membership(ownerB, writerB, "member");

        projectB = createProject(ownerB, "Project Beta");
        pageB = createLandingPage(projectB, "Landing Beta");
        domainB = createDomain(projectB, pageB, "beta-" + UUID.randomUUID().toString().substring(0, 8) + ".customer.test");

        // Outsider
        outsider = createUser("outsider." + UUID.randomUUID() + "@example.test");

        // Dual Member: member in Workspace A and member in Workspace B
        dualMember = createUser("dual." + UUID.randomUUID() + "@example.test");
        membership(ownerA, dualMember, "member");
        membership(ownerB, dualMember, "member");

        // Auth Bearer Tokens
        ownerABearer = "Bearer " + jwt.generateToken(ownerA.getId(), ownerA.getEmail());
        observerABearer = "Bearer " + jwt.generateToken(observerA.getId(), observerA.getEmail());
        writerABearer = "Bearer " + jwt.generateToken(writerA.getId(), writerA.getEmail());
        ownerBBearer = "Bearer " + jwt.generateToken(ownerB.getId(), ownerB.getEmail());
        writerBBearer = "Bearer " + jwt.generateToken(writerB.getId(), writerB.getEmail());
        outsiderBearer = "Bearer " + jwt.generateToken(outsider.getId(), outsider.getEmail());
        dualMemberBearer = "Bearer " + jwt.generateToken(dualMember.getId(), dualMember.getEmail());
    }

    // =========================================================================
    // 1. POST /api/projects/{projectId}/domains/{domainId}/verify
    // =========================================================================

    @Test
    @DisplayName("Verify Endpoint: Observer with PROJECT_READ only is rejected with 403 FORBIDDEN")
    void verifyEndpoint_observerWithProjectRead_returns403Forbidden() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", observerABearer))
                .andExpect(status().isForbidden());

        // Domain verification status in database must remain unmodified
        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("pending");
    }

    @Test
    @DisplayName("Verify Endpoint: Member with PROJECT_WRITE is permitted with 200 OK")
    void verifyEndpoint_memberWithProjectWrite_returns200Ok() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", writerABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(domainA.getId()))
                .andExpect(jsonPath("$.domain").value(domainA.getDomain()))
                .andExpect(jsonPath("$.verificationStatus").value("pending_activation"))
                .andExpect(jsonPath("$.simulated").value(false));

        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("pending_activation");
    }

    @Test
    @DisplayName("Verify Endpoint: Project Owner is permitted with 200 OK")
    void verifyEndpoint_projectOwner_returns200Ok() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", ownerABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(domainA.getId()))
                .andExpect(jsonPath("$.verificationStatus").value("pending_activation"));
    }

    @Test
    @DisplayName("Verify Endpoint: Outsider receives 404 NOT_FOUND (no project info leak)")
    void verifyEndpoint_outsider_returns404NotFound() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", outsiderBearer))
                .andExpect(status().isNotFound());

        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("pending");
    }

    @Test
    @DisplayName("Verify Endpoint: Unauthenticated request receives 401 UNAUTHORIZED")
    void verifyEndpoint_unauthenticated_returns401Unauthorized() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Verify Endpoint: Provisioning domain returns 409 CONFLICT guard")
    void verifyEndpoint_provisioningDomain_returns409Conflict() throws Exception {
        domainA.setVerificationStatus("provisioning");
        customDomains.saveAndFlush(domainA);

        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", writerABearer))
                .andExpect(status().isConflict());
    }

    // =========================================================================
    // 2. POST /api/projects/{projectId}/domains/{domainId}/simulate-verify
    // =========================================================================

    @Test
    @DisplayName("Simulate-Verify: Observer with PROJECT_READ only is rejected with 403 FORBIDDEN")
    void simulateVerify_observerWithProjectRead_returns403Forbidden() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", observerABearer))
                .andExpect(status().isForbidden());

        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("pending");
        assertThat(fresh.getVerifiedAt()).isNull();
    }

    @Test
    @DisplayName("Simulate-Verify: Member with PROJECT_WRITE is permitted with 200 OK and simulated flag")
    void simulateVerify_memberWithProjectWrite_returns200Ok() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", writerABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(domainA.getId()))
                .andExpect(jsonPath("$.domain").value(domainA.getDomain()))
                .andExpect(jsonPath("$.verificationStatus").value("simulated"))
                .andExpect(jsonPath("$.simulated").value(true))
                .andExpect(jsonPath("$.verifiedAt").isNotEmpty());

        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("simulated");
        assertThat(fresh.getVerifiedAt()).isNotNull();
    }

    @Test
    @DisplayName("Simulate-Verify: Project Owner is permitted with 200 OK")
    void simulateVerify_projectOwner_returns200Ok() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", ownerABearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verificationStatus").value("simulated"))
                .andExpect(jsonPath("$.simulated").value(true));
    }

    @Test
    @DisplayName("Simulate-Verify: Outsider receives 404 NOT_FOUND")
    void simulateVerify_outsider_returns404NotFound() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", outsiderBearer))
                .andExpect(status().isNotFound());

        CustomDomain fresh = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(fresh.getVerificationStatus()).isEqualTo("pending");
    }

    @Test
    @DisplayName("Simulate-Verify: Unauthenticated request receives 401 UNAUTHORIZED")
    void simulateVerify_unauthenticated_returns401Unauthorized() throws Exception {
        http.perform(post("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId() + "/simulate-verify"))
                .andExpect(status().isUnauthorized());
    }

    // =========================================================================
    // 3. Cross-Project Domain Access & Multi-Tenant Security Isolation
    // =========================================================================

    @Test
    @DisplayName("Cross-Project Attack: Verifying Domain A via Project B URL returns 404 NOT_FOUND")
    void crossProject_verifyDomainViaDifferentProjectUrl_returns404NotFound() throws Exception {
        // User B has write permissions on Project B, but Domain A belongs to Project A
        http.perform(post("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", writerBBearer))
                .andExpect(status().isNotFound());

        // Domain A remains in pending status
        CustomDomain freshA = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(freshA.getVerificationStatus()).isEqualTo("pending");
    }

    @Test
    @DisplayName("Cross-Project Attack: Simulate-verifying Domain A via Project B URL returns 404 NOT_FOUND")
    void crossProject_simulateVerifyDomainViaDifferentProjectUrl_returns404NotFound() throws Exception {
        http.perform(post("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", writerBBearer))
                .andExpect(status().isNotFound());

        CustomDomain freshA = customDomains.findById(domainA.getId()).orElseThrow();
        assertThat(freshA.getVerificationStatus()).isEqualTo("pending");
        assertThat(freshA.getVerifiedAt()).isNull();
    }

    @Test
    @DisplayName("Cross-Project Attack: Reading Domain A metadata via Project B URL returns 404 NOT_FOUND")
    void crossProject_getDomainViaDifferentProjectUrl_returns404NotFound() throws Exception {
        http.perform(get("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", writerBBearer))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Cross-Project Attack: Deleting Domain A via Project B URL returns 404 NOT_FOUND")
    void crossProject_deleteDomainViaDifferentProjectUrl_returns404NotFound() throws Exception {
        http.perform(delete("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", writerBBearer))
                .andExpect(status().isNotFound());

        // Domain A must still exist in DB
        assertThat(customDomains.findById(domainA.getId())).isPresent();
    }

    @Test
    @DisplayName("Multi-Tenant Isolation: Dual-project member cannot cross-reference Domain A in Project B endpoints")
    void crossProject_dualProjectMemberCannotCrossReferenceDomain() throws Exception {
        // Dual member has PROJECT_WRITE on both Project A and Project B.
        // Even so, Project B URL cannot manipulate Domain A.
        http.perform(post("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId() + "/verify")
                        .header("Authorization", dualMemberBearer))
                .andExpect(status().isNotFound());

        http.perform(post("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId() + "/simulate-verify")
                        .header("Authorization", dualMemberBearer))
                .andExpect(status().isNotFound());

        http.perform(get("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", dualMemberBearer))
                .andExpect(status().isNotFound());

        http.perform(delete("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", dualMemberBearer))
                .andExpect(status().isNotFound());

        // But Dual member CAN operate on Domain A through Project A's URL
        http.perform(get("/api/projects/" + projectA.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", dualMemberBearer))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Multi-Tenant Collision: Registering existing domain from Project A into Project B returns 409 CONFLICT")
    void crossProject_domainNameCollisionAcrossProjects_returns409Conflict() throws Exception {
        var req = new CreateCustomDomainRequest(domainA.getDomain(), pageB.getId());

        http.perform(post("/api/projects/" + projectB.getId() + "/domains")
                        .header("Authorization", writerBBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Multi-Tenant Isolation: Attaching Project A Landing Page to Domain in Project B returns 404 NOT_FOUND")
    void crossProject_landingPageStealingAcrossProjects_returns404NotFound() throws Exception {
        String newDomain = "stolen-lp-" + UUID.randomUUID().toString().substring(0, 8) + ".customer.test";
        var req = new CreateCustomDomainRequest(newDomain, pageA.getId());

        http.perform(post("/api/projects/" + projectB.getId() + "/domains")
                        .header("Authorization", writerBBearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNotFound());
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private User createUser(String email) {
        User u = new User();
        u.setEmail(email);
        u.setName("Test " + email);
        u.setPassword("unused-test-pass");
        u.setRole("founder");
        return users.saveAndFlush(u);
    }

    private void teamPlan(User owner) {
        Subscription s = new Subscription();
        s.setUserId(owner.getId());
        s.setTier("team");
        s.setStripeStatus("active");
        s.setCreditsRemaining(500);
        s.setCreditsTotal(500);
        subscriptions.saveAndFlush(s);
    }

    private void membership(User owner, User member, String role) {
        TeamMembership m = new TeamMembership();
        m.setOwnerUserId(owner.getId());
        m.setMemberUserId(member.getId());
        m.setRoleKey(role);
        memberships.saveAndFlush(m);
    }

    private Project createProject(User owner, String name) {
        var dto = projectService.createProject(owner.getId(), new ProjectDraftReq(name, "Founders", "b2b_saas"));
        return projects.findById(dto.id()).orElseThrow();
    }

    private LandingPage createLandingPage(Project project, String headline) {
        LandingPage page = new LandingPage();
        page.setProjectId(project.getId());
        page.setHypothesis("Hypothesis for " + headline);
        page.setAudience("Founders");
        page.setHeadline(headline);
        page.setSlug(UUID.randomUUID().toString());
        page.setState("published");
        return pages.saveAndFlush(page);
    }

    private CustomDomain createDomain(Project project, LandingPage page, String domainName) {
        CustomDomain domain = new CustomDomain(project.getId(), page.getId(), domainName);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending");
        domain.setVerificationToken("token_" + UUID.randomUUID());
        return customDomains.saveAndFlush(domain);
    }
}
