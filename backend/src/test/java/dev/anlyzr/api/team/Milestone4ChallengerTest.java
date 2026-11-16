package dev.anlyzr.api.team;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.AnlyzrApplication;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = AnlyzrApplication.class, properties = {
        "anlyzr.board.rate-limit.max-starts=1000",
        "anlyzr.research.rate-limit.max-requests=1000",
        "anlyzr.domains.simulation.enabled=true"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class Milestone4ChallengerTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private SubscriptionRepository subscriptionRepository;
    @Autowired private ProjectRepository projectRepository;
    @Autowired private ProjectService projectService;
    @Autowired private CustomDomainRepository customDomainRepository;
    @Autowired private TeamService teamService;
    @Autowired private TeamAccessService teamAccessService;
    @Autowired private TeamMembershipRepository teamMembershipRepository;
    @Autowired private JwtUtil jwtUtil;

    @MockBean private EmailService emailService;

    private User owner;
    private User observer;
    private User member;
    private User outsider;
    private Project project;
    private Subscription ownerSubscription;

    private String ownerAuth;
    private String observerAuth;
    private String memberAuth;
    private String outsiderAuth;

    @BeforeEach
    void setUp() {
        owner = createUser("owner." + UUID.randomUUID() + "@anlyzr.test");
        observer = createUser("observer." + UUID.randomUUID() + "@anlyzr.test");
        member = createUser("member." + UUID.randomUUID() + "@anlyzr.test");
        outsider = createUser("outsider." + UUID.randomUUID() + "@anlyzr.test");

        ownerSubscription = new Subscription();
        ownerSubscription.setUserId(owner.getId());
        ownerSubscription.setTier("team");
        ownerSubscription.setStripeStatus("active");
        ownerSubscription.setCreditsRemaining(500);
        ownerSubscription.setCreditsTotal(500);
        subscriptionRepository.saveAndFlush(ownerSubscription);

        var observerRole = teamService.saveRole(owner.getId(), owner.getId(), null, "Observer",
                Set.of(TeamPermission.PROJECT_READ));
        TeamMembership observerMembership = new TeamMembership();
        observerMembership.setOwnerUserId(owner.getId());
        observerMembership.setMemberUserId(observer.getId());
        observerMembership.setRoleKey(observerRole.id());
        teamMembershipRepository.saveAndFlush(observerMembership);

        TeamMembership memberMembership = new TeamMembership();
        memberMembership.setOwnerUserId(owner.getId());
        memberMembership.setMemberUserId(member.getId());
        memberMembership.setRoleKey("member");
        teamMembershipRepository.saveAndFlush(memberMembership);

        var draft = new ProjectDraftReq("Challenge Test Project", "Founders", "b2b_saas");
        var projectDto = projectService.createProject(owner.getId(), draft);
        project = projectRepository.findById(projectDto.id()).orElseThrow();

        ownerAuth = "Bearer " + jwtUtil.generateToken(owner.getId(), owner.getEmail());
        observerAuth = "Bearer " + jwtUtil.generateToken(observer.getId(), observer.getEmail());
        memberAuth = "Bearer " + jwtUtil.generateToken(member.getId(), member.getEmail());
        outsiderAuth = "Bearer " + jwtUtil.generateToken(outsider.getId(), outsider.getEmail());
    }

    private User createUser(String email) {
        User u = new User();
        u.setEmail(email);
        u.setName("User " + email);
        u.setPassword("unused-test-pass");
        u.setRole("founder");
        return userRepository.saveAndFlush(u);
    }

    private CustomDomain createDomain(String projectId, String host, String status) {
        CustomDomain domain = new CustomDomain(projectId, null, host);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus(status);
        domain.setVerificationToken("token_" + UUID.randomUUID());
        return customDomainRepository.saveAndFlush(domain);
    }

    @Test
    @DisplayName("Challenge 1: DELETE domain with PROJECT_READ only (Observer) must return 403 Forbidden")
    void deleteDomainForbiddenForObserverWithProjectReadOnly() throws Exception {
        CustomDomain domain = createDomain(project.getId(), "obs-test-" + UUID.randomUUID().toString().substring(0, 8) + ".org", "pending");

        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", observerAuth))
                .andExpect(status().isForbidden());

        // Domain must still exist in database
        assertThat(customDomainRepository.findById(domain.getId())).isPresent();
    }

    @Test
    @DisplayName("Challenge 2: DELETE domain with PROJECT_WRITE (Member) must succeed with 204 No Content")
    void deleteDomainSucceedsForMemberWithProjectWrite() throws Exception {
        CustomDomain domain = createDomain(project.getId(), "mem-test-" + UUID.randomUUID().toString().substring(0, 8) + ".org", "pending");

        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", memberAuth))
                .andExpect(status().isNoContent());

        // Domain must be deleted from database
        assertThat(customDomainRepository.findById(domain.getId())).isEmpty();
    }

    @Test
    @DisplayName("Challenge 3A: Member removed mid-lifecycle loses access immediately (404 Not Found)")
    void memberRevocationMidLifecycleReturnsNotFound() throws Exception {
        CustomDomain domain = createDomain(project.getId(), "rev-test-" + UUID.randomUUID().toString().substring(0, 8) + ".org", "pending");

        // Before removal: member can read domains
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth))
                .andExpect(status().isOk());

        // Revoke membership mid-lifecycle
        teamService.removeMember(owner.getId(), member.getId());

        // After removal: Member with previously valid JWT receives 404 (does not leak project existence)
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest("new.example.org", null))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Challenge 3B: Custom role demoted mid-lifecycle from WRITE to READ blocks mutations with 403")
    void roleDemotedMidLifecycleBlocksMutations() throws Exception {
        User customUser = createUser("custom." + UUID.randomUUID() + "@anlyzr.test");
        var customRole = teamService.saveRole(owner.getId(), owner.getId(), null, "CustomWriter",
                Set.of(TeamPermission.PROJECT_READ, TeamPermission.PROJECT_WRITE));
        TeamMembership customMembership = new TeamMembership();
        customMembership.setOwnerUserId(owner.getId());
        customMembership.setMemberUserId(customUser.getId());
        customMembership.setRoleKey(customRole.id());
        teamMembershipRepository.saveAndFlush(customMembership);

        String customAuth = "Bearer " + jwtUtil.generateToken(customUser.getId(), customUser.getEmail());

        // Can create domain initially
        String domainName = "custom-" + UUID.randomUUID().toString().substring(0, 8) + ".org";
        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", customAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest(domainName, null))))
                .andExpect(status().isCreated());

        CustomDomain domain = customDomainRepository.findByDomain(domainName).orElseThrow();

        // Demote role mid-lifecycle to PROJECT_READ only
        teamService.saveRole(owner.getId(), owner.getId(), customRole.id(), "CustomDemoted",
                Set.of(TeamPermission.PROJECT_READ));

        // Read still succeeds
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", customAuth))
                .andExpect(status().isOk());

        // Write is now forbidden
        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", customAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest("another.example.org", null))))
                .andExpect(status().isForbidden());

        // Delete is now forbidden
        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", customAuth))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Challenge 3C: Team subscription lapse mid-lifecycle revokes team access (404 Not Found)")
    void subscriptionLapseMidLifecycleRevokesAccess() throws Exception {
        // Active team subscription allows member read
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth))
                .andExpect(status().isOk());

        // Owner subscription lapses/downgrades to free
        ownerSubscription.setTier("free");
        ownerSubscription.setStripeStatus("canceled");
        subscriptionRepository.saveAndFlush(ownerSubscription);

        // Member is immediately locked out
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", memberAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest("lapse.example.org", null))))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Challenge 4: Domain endpoints on non-existent project return 404 Not Found")
    void nonExistentProjectReturnsNotFound() throws Exception {
        String nonExistentProjectId = UUID.randomUUID().toString();

        // Member
        mockMvc.perform(get("/api/projects/" + nonExistentProjectId + "/domains")
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/projects/" + nonExistentProjectId + "/domains")
                        .header("Authorization", memberAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest("fake.example.org", null))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/projects/" + nonExistentProjectId + "/domains/some-domain-id")
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());

        // Owner
        mockMvc.perform(get("/api/projects/" + nonExistentProjectId + "/domains")
                        .header("Authorization", ownerAuth))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/projects/" + nonExistentProjectId + "/domains")
                        .header("Authorization", ownerAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest("fake.example.org", null))))
                .andExpect(status().isNotFound());

        // Outsider
        mockMvc.perform(get("/api/projects/" + nonExistentProjectId + "/domains")
                        .header("Authorization", outsiderAuth))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Challenge 5: Cross-project domain deletion is prevented and returns 404 Not Found")
    void crossProjectDomainDeletionPrevented() throws Exception {
        // Project A (created in setUp) has domain A
        CustomDomain domainA = createDomain(project.getId(), "proja-" + UUID.randomUUID().toString().substring(0, 8) + ".org", "pending");

        // Project B created by owner
        var draftB = new ProjectDraftReq("Project B", "Audience B", "b2b_saas");
        var projectDtoB = projectService.createProject(owner.getId(), draftB);
        Project projectB = projectRepository.findById(projectDtoB.id()).orElseThrow();

        // Attempt to delete domainA using Project B URL
        mockMvc.perform(delete("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", memberAuth))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/projects/" + projectB.getId() + "/domains/" + domainA.getId())
                        .header("Authorization", ownerAuth))
                .andExpect(status().isNotFound());

        // Domain A must remain intact in Project A
        assertThat(customDomainRepository.findById(domainA.getId())).isPresent();
    }

    @Test
    @DisplayName("Challenge 6: DELETE verified or active domain returns 409 Conflict")
    void deleteVerifiedDomainBlockedWithConflict() throws Exception {
        CustomDomain verifiedDomain = createDomain(project.getId(), "live-" + UUID.randomUUID().toString().substring(0, 8) + ".org", "verified");
        verifiedDomain.setActivationCertificateArn("arn:aws:acm:us-east-1:123456789012:certificate/abc");
        customDomainRepository.saveAndFlush(verifiedDomain);

        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + verifiedDomain.getId())
                        .header("Authorization", memberAuth))
                .andExpect(status().isConflict());

        // Domain must NOT be deleted
        assertThat(customDomainRepository.findById(verifiedDomain.getId())).isPresent();
    }
}
