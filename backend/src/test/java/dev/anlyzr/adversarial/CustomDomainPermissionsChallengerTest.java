package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.team.TeamService;
import dev.anlyzr.config.EmailProperties;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = dev.anlyzr.AnlyzrApplication.class, properties = {
        "anlyzr.board.rate-limit.max-starts=1000",
        "anlyzr.research.rate-limit.max-requests=1000",
        "OUTREACH_TRACKING_ENABLED=true",
        "anlyzr.domains.simulation.enabled=true"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
public class CustomDomainPermissionsChallengerTest {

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
    @Autowired private EmailProperties emailProperties;
    @Autowired private JwtUtil jwtUtil;

    @MockBean private EmailService emailService;

    private User owner;
    private User readerUser;
    private User writerUser;
    private User outsiderUser;
    private Project project;
    private String ownerAuth;
    private String readerAuth;
    private String writerAuth;
    private String outsiderAuth;

    @BeforeEach
    void setUp() {
        owner = createUser("owner." + UUID.randomUUID() + "@anlyzr.test");
        readerUser = createUser("reader." + UUID.randomUUID() + "@anlyzr.test");
        writerUser = createUser("writer." + UUID.randomUUID() + "@anlyzr.test");
        outsiderUser = createUser("outsider." + UUID.randomUUID() + "@anlyzr.test");

        Subscription teamSub = new Subscription();
        teamSub.setUserId(owner.getId());
        teamSub.setTier("team");
        teamSub.setStripeStatus("active");
        teamSub.setCreditsRemaining(500);
        teamSub.setCreditsTotal(500);
        subscriptionRepository.saveAndFlush(teamSub);

        var observerRole = teamService.saveRole(owner.getId(), owner.getId(), null, "Observer",
                Set.of(TeamPermission.PROJECT_READ));
        TeamMembership readerMembership = new TeamMembership();
        readerMembership.setOwnerUserId(owner.getId());
        readerMembership.setMemberUserId(readerUser.getId());
        readerMembership.setRoleKey(observerRole.id());
        teamMembershipRepository.saveAndFlush(readerMembership);

        var editorRole = teamService.saveRole(owner.getId(), owner.getId(), null, "Editor",
                Set.of(TeamPermission.PROJECT_READ, TeamPermission.PROJECT_WRITE));
        TeamMembership writerMembership = new TeamMembership();
        writerMembership.setOwnerUserId(owner.getId());
        writerMembership.setMemberUserId(writerUser.getId());
        writerMembership.setRoleKey(editorRole.id());
        teamMembershipRepository.saveAndFlush(writerMembership);

        var draft = new ProjectDraftReq("Domain Sec Project", "Security Architects", "b2b_saas");
        var projectDto = projectService.createProject(owner.getId(), draft);
        project = projectRepository.findById(projectDto.id()).orElseThrow();

        ownerAuth = "Bearer " + jwtUtil.generateToken(owner.getId(), owner.getEmail());
        readerAuth = "Bearer " + jwtUtil.generateToken(readerUser.getId(), readerUser.getEmail());
        writerAuth = "Bearer " + jwtUtil.generateToken(writerUser.getId(), writerUser.getEmail());
        outsiderAuth = "Bearer " + jwtUtil.generateToken(outsiderUser.getId(), outsiderUser.getEmail());

        org.mockito.Mockito.when(emailService.getOutreachProviderStatus())
                .thenReturn(EmailService.OutreachProviderStatus.SMTP_READY);
    }

    private User createUser(String email) {
        User u = new User();
        u.setEmail(email);
        u.setName("Test " + email);
        u.setPassword("unused-test-pass");
        u.setRole("founder");
        return userRepository.saveAndFlush(u);
    }

    @Test
    @DisplayName("CHALLENGE 2A: GET /api/projects/{projectId}/domains access control matrix")
    void customDomainListPermissions() throws Exception {
        // 1. Outsider receives 404 (does not leak project existence)
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", outsiderAuth))
                .andExpect(status().isNotFound());

        // 2. Reader (PROJECT_READ) is permitted -> 200 OK
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", readerAuth))
                .andExpect(status().isOk());

        // 3. Writer (PROJECT_READ + PROJECT_WRITE) is permitted -> 200 OK
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", writerAuth))
                .andExpect(status().isOk());

        // 4. Owner is permitted -> 200 OK
        mockMvc.perform(get("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", ownerAuth))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("CHALLENGE 2B: POST /api/projects/{projectId}/domains - Reader receives 403 Forbidden, Writer receives 201 Created")
    void customDomainCreatePermissions() throws Exception {
        String domainReader = "reader-" + UUID.randomUUID().toString().substring(0, 8) + ".challenger-test.org";
        String domainWriter = "writer-" + UUID.randomUUID().toString().substring(0, 8) + ".challenger-test.org";
        String domainOutsider = "outsider-" + UUID.randomUUID().toString().substring(0, 8) + ".challenger-test.org";

        // 1. Outsider receives 404
        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", outsiderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest(domainOutsider, null))))
                .andExpect(status().isNotFound());

        // 2. Reader receives 403 FORBIDDEN (authenticated workspace member lacking PROJECT_WRITE)
        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", readerAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest(domainReader, null))))
                .andExpect(status().isForbidden());

        // 3. Writer receives 201 CREATED (has PROJECT_WRITE)
        mockMvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", writerAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateCustomDomainRequest(domainWriter, null))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.domain").value(domainWriter))
                .andExpect(jsonPath("$.verificationStatus").value("pending"));
    }

    @Test
    @DisplayName("CHALLENGE 2C: DELETE /api/projects/{projectId}/domains/{domainId} permissions")
    void customDomainDeletePermissions() throws Exception {
        CustomDomain domain = new CustomDomain(project.getId(), null, "del-" + UUID.randomUUID().toString().substring(0, 8) + ".challenger-test.org");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending");
        domain.setVerificationToken("tok_123");
        domain = customDomainRepository.saveAndFlush(domain);

        // 1. Outsider receives 404
        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", outsiderAuth))
                .andExpect(status().isNotFound());

        // 2. Reader receives 403 FORBIDDEN
        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", readerAuth))
                .andExpect(status().isForbidden());

        // 3. Writer receives 204 NO CONTENT
        mockMvc.perform(delete("/api/projects/" + project.getId() + "/domains/" + domain.getId())
                        .header("Authorization", writerAuth))
                .andExpect(status().isNoContent());

        assertThat(customDomainRepository.findById(domain.getId())).isEmpty();
    }

    @Test
    @DisplayName("CHALLENGE 4: Outreach status reports actual emailProperties and trackingSupported: true")
    void outreachStatusReportsRealProperties() throws Exception {
        mockMvc.perform(get("/api/auth/outreach-status")
                        .header("Authorization", ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trackingEnabled").value(emailProperties.isOutreachTrackingEnabled()))
                .andExpect(jsonPath("$.trackingSupported").value(true));
    }
}
