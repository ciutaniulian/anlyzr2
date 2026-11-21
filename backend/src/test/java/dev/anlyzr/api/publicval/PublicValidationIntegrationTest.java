package dev.anlyzr.api.publicval;

import dev.anlyzr.api.auth.McpApiTokenService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.team.TeamRole;
import dev.anlyzr.api.team.TeamRoleRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:public-validation-it;DB_CLOSE_DELAY=-1;MODE=PostgreSQL"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class PublicValidationIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JwtUtil jwt;
    @Autowired private UserRepository users;
    @Autowired private ProjectRepository projects;
    @Autowired private LandingPageRepository landingPages;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private TeamMembershipRepository memberships;
    @Autowired private TeamRoleRepository roles;
    @Autowired private McpApiTokenService mcpTokens;

    @Test
    @DisplayName("GET /api/public/v/{slug} and POST /api/public/v/{slug}/view return 200 OK for published page and increment concurrent counters accurately")
    void publicPageHappyPathsAndConcurrentViewAndConversionCounters() throws Exception {
        User owner = createUser("owner");
        Project project = createProject(owner.getId(), "Cloud Cost Guard");
        String slug = "cloud-cost-guard-" + UUID.randomUUID().toString().substring(0, 8);
        LandingPage page = createPublishedLandingPage(project.getId(), slug, "Cut Kubernetes spend by 40%");

        // 1. 200 OK on GET /api/public/v/{slug}
        mvc.perform(get("/api/public/v/" + slug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.projectName").value("Cloud Cost Guard"))
                .andExpect(jsonPath("$.page.slug").value(slug))
                .andExpect(jsonPath("$.page.headline").value("Cut Kubernetes spend by 40%"));

        // 2. 200 OK on POST /api/public/v/{slug}/view
        mvc.perform(post("/api/public/v/" + slug + "/view"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        assertThat(landingPages.findById(page.getId()).orElseThrow().getVisitorCount()).isEqualTo(1);

        // 3. Concurrent view and conversion counter increments without lost updates
        int concurrentViews = 8;
        int concurrentConversions = 6;
        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Callable<Integer>> tasks = new ArrayList<>();
            for (int i = 0; i < concurrentViews; i++) {
                tasks.add(() -> mvc.perform(post("/api/public/v/" + slug + "/view"))
                        .andReturn().getResponse().getStatus());
            }
            for (int i = 0; i < concurrentConversions; i++) {
                final int idx = i;
                tasks.add(() -> mvc.perform(post("/api/public/v/" + slug + "/conversion")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"email\":\"lead" + idx + "@acme.test\",\"name\":\"Lead " + idx + "\",\"action\":\"Request early access\",\"notes\":\"Interested in pilot\"}"))
                        .andReturn().getResponse().getStatus());
            }

            List<Future<Integer>> results = pool.invokeAll(tasks, 15, TimeUnit.SECONDS);
            for (Future<Integer> future : results) {
                assertThat(future.get()).isEqualTo(200);
            }
        } finally {
            pool.shutdownNow();
        }

        LandingPage updated = landingPages.findById(page.getId()).orElseThrow();
        assertThat(updated.getVisitorCount()).isEqualTo(1 + concurrentViews);
        assertThat(updated.getCtaClickCount()).isEqualTo(concurrentConversions);
        assertThat(updated.getSignupCount()).isEqualTo(concurrentConversions);
    }

    @Test
    @DisplayName("Lead PII endpoint GET /api/projects/{id}/landing-pages/{pageId}/submissions enforces RBAC and cross-project isolation")
    void leadPiiSubmissionsEndpointEnforcesRbacAndCrossProjectIsolation() throws Exception {
        User owner = createUser("owner");
        Subscription teamSub = new Subscription();
        teamSub.setUserId(owner.getId());
        teamSub.setTier("team");
        teamSub.setStripeStatus("active");
        teamSub.setCreditsRemaining(2500);
        teamSub.setCreditsTotal(2500);
        subscriptions.saveAndFlush(teamSub);

        Project projectA = createProject(owner.getId(), "Project A");
        String slugA = "proj-a-" + UUID.randomUUID().toString().substring(0, 8);
        LandingPage pageA = createPublishedLandingPage(projectA.getId(), slugA, "Headline A");

        User otherOwner = createUser("other");
        Project projectB = createProject(otherOwner.getId(), "Project B");
        String slugB = "proj-b-" + UUID.randomUUID().toString().substring(0, 8);
        LandingPage pageB = createPublishedLandingPage(projectB.getId(), slugB, "Headline B");

        User teamMember = createUser("member");
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(teamMember.getId());
        membership.setRoleKey("member");
        memberships.saveAndFlush(membership);

        User revokedRoleUser = createUser("no-read");
        TeamRole emptyRole = new TeamRole();
        emptyRole.setOwnerUserId(owner.getId());
        emptyRole.setName("TeamManageOnly");
        emptyRole.setPermissions(Set.of(TeamPermission.TEAM_MANAGE));
        emptyRole = roles.saveAndFlush(emptyRole);
        TeamMembership noReadMembership = new TeamMembership();
        noReadMembership.setOwnerUserId(owner.getId());
        noReadMembership.setMemberUserId(revokedRoleUser.getId());
        noReadMembership.setRoleKey(emptyRole.getId());
        memberships.saveAndFlush(noReadMembership);

        // Record a lead submission on pageA
        mvc.perform(post("/api/public/v/" + slugA + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"pii.lead@enterprise.test\",\"name\":\"Jane Buyer\",\"action\":\"Join Waitlist\",\"notes\":\"Need SOC2\"}"))
                .andExpect(status().isOk());

        String submissionsUrl = "/api/projects/" + projectA.getId() + "/landing-pages/" + pageA.getId() + "/submissions";

        // 1. Unauthenticated -> 401 Unauthorized
        mvc.perform(get(submissionsUrl))
                .andExpect(status().isUnauthorized());

        // 2. Non-owner / outsider -> 404 Not Found
        String outsiderBearer = "Bearer " + jwt.generateToken(otherOwner.getId(), otherOwner.getEmail());
        mvc.perform(get(submissionsUrl).header("Authorization", outsiderBearer))
                .andExpect(status().isNotFound());

        // 3. Team member without PROJECT_READ -> 404 Not Found (cannot access workspace)
        String noReadBearer = "Bearer " + jwt.generateToken(revokedRoleUser.getId(), revokedRoleUser.getEmail());
        mvc.perform(get(submissionsUrl).header("Authorization", noReadBearer))
                .andExpect(status().isNotFound());

        // 4. Cross-project pageId mismatch (owner of projectA requesting pageB under projectA) -> 404 Not Found
        String ownerBearer = "Bearer " + jwt.generateToken(owner.getId(), owner.getEmail());
        mvc.perform(get("/api/projects/" + projectA.getId() + "/landing-pages/" + pageB.getId() + "/submissions")
                        .header("Authorization", ownerBearer))
                .andExpect(status().isNotFound());

        // 5. Authorized project owner -> 200 OK with lead PII
        mvc.perform(get(submissionsUrl).header("Authorization", ownerBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].email").value("pii.lead@enterprise.test"))
                .andExpect(jsonPath("$[0].name").value("Jane Buyer"))
                .andExpect(jsonPath("$[0].action").value("Join Waitlist"));

        // 6. Authorized team member with PROJECT_READ -> 200 OK with lead PII
        String memberBearer = "Bearer " + jwt.generateToken(teamMember.getId(), teamMember.getEmail());
        mvc.perform(get(submissionsUrl).header("Authorization", memberBearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].email").value("pii.lead@enterprise.test"));
    }

    private User createUser(String prefix) {
        User u = new User();
        u.setName(prefix);
        u.setEmail(prefix + "-" + UUID.randomUUID() + "@example.test");
        u.setPassword("unused");
        u.setRole("founder");
        return users.saveAndFlush(u);
    }

    private Project createProject(String userId, String name) {
        Project p = new Project();
        p.setUserId(userId);
        p.setName(name);
        p.setOriginalIdea(name + " idea");
        p.setTargetCustomer("DevOps Teams");
        p.setSynthetic(false);
        return projects.saveAndFlush(p);
    }

    private LandingPage createPublishedLandingPage(String projectId, String slug, String headline) {
        LandingPage lp = new LandingPage();
        lp.setProjectId(projectId);
        lp.setSlug(slug);
        lp.setHypothesis("DevOps teams will sign up for automated cost optimization.");
        lp.setAudience("DevOps & Platform Engineering Leaders");
        lp.setHeadline(headline);
        lp.setSubheadline("Automated validation");
        lp.setValueProposition("Save hours every week");
        lp.setCta("Request early access");
        lp.setState("published");
        lp.setPublishedAt(Instant.now());
        return landingPages.saveAndFlush(lp);
    }
}
