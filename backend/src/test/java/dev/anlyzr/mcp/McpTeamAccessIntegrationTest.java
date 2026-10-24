package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("dev")
class McpTeamAccessIntegrationTest {
    @Autowired private UserRepository users;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private TeamMembershipRepository memberships;
    @Autowired private ProjectService projects;
    @Autowired private McpToolRegistry tools;
    @Autowired private ObjectMapper json;

    @Test
    void memberCanInspectSharedProjectButRevocationAndPlanDowngradeTakeEffectOnNextToolCall() throws Exception {
        User owner = user("owner");
        User member = user("member");
        User outsider = user("outsider");
        String projectId = projects.createProject(owner.getId(),
                new ProjectDraftReq("Shared research", "Founders", "b2b_saas")).id();
        Subscription ownerPlan = subscriptions.findByUserId(owner.getId()).orElseGet(() -> {
            Subscription created = new Subscription();
            created.setUserId(owner.getId());
            return created;
        });
        ownerPlan.setTier("team");
        subscriptions.saveAndFlush(ownerPlan);
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membership = memberships.saveAndFlush(membership);
        var arguments = json.readTree("{\"projectId\":\"" + projectId + "\"}");

        assertThat(tools.executeTool(member.getId(), null, "anlyzr_inspect_project", arguments))
                .containsKey("content");
        assertThatThrownBy(() -> tools.executeTool(outsider.getId(), null,
                "anlyzr_inspect_project", arguments))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));

        memberships.delete(membership);
        memberships.flush();
        assertThatThrownBy(() -> tools.executeTool(member.getId(), null,
                "anlyzr_inspect_project", arguments))
                .isInstanceOf(ResponseStatusException.class);

        membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        memberships.saveAndFlush(membership);
        ownerPlan.setTier("free");
        subscriptions.saveAndFlush(ownerPlan);
        assertThatThrownBy(() -> tools.executeTool(member.getId(), null,
                "anlyzr_inspect_project", arguments))
                .isInstanceOf(ResponseStatusException.class);
    }

    private User user(String label) {
        User user = new User();
        user.setName(label);
        user.setEmail(label + ".mcp.team." + java.util.UUID.randomUUID() + "@example.test");
        user.setPassword("unused-test-password");
        user.setRole("founder");
        return users.saveAndFlush(user);
    }
}
