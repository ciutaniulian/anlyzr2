package dev.anlyzr.api.team;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import java.util.Set;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"anlyzr.board.rate-limit.max-starts=1000", "anlyzr.research.rate-limit.max-requests=1000"})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
class TeamPermissionsIntegrationTest {
    @Autowired TeamService teams;
    @Autowired TeamAccessService access;
    @Autowired TeamMembershipRepository memberships;
    @Autowired TeamInvitationRepository invitations;
    @Autowired UserRepository users;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired ProjectRepository projects;
    @Autowired ProjectService projectService;
    @Autowired ValidationBoardService board;
    @Autowired JwtUtil jwt;
    @Autowired MockMvc http;
    @MockBean EmailService email;

    @Test void writeAndTeamManagementDoNotImplicitlyGrantResearchBoardSendingOrAdministratorRights() throws Exception {
        User owner=user(), writer=user(), candidate=user(); teamPlan(owner);
        var role=teams.saveRole(owner.getId(),owner.getId(),null,"Coordinator",Set.of(TeamPermission.PROJECT_READ,TeamPermission.PROJECT_WRITE,TeamPermission.TEAM_MANAGE));
        membership(owner,writer,role.id());
        Project project=project(owner);
        String bearer="Bearer "+jwt.generateToken(writer.getId(),writer.getEmail());
        http.perform(get("/api/team/projects/"+project.getId()+"/access").header("Authorization",bearer)).andExpect(status().isOk());
        http.perform(patch("/api/projects/"+project.getId()).header("Authorization",bearer).contentType("application/json").content("{\"name\":\"Permitted edit\"}"))
                .andExpect(status().isOk());
        for(String suffix:new String[]{"/research","/validation-board-runs","/campaigns/x/dispatch","/campaigns/x/approve","/campaigns/x/deliveries/y/retry"})
            http.perform(post("/api/projects/"+project.getId()+suffix).header("Authorization",bearer).contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden());
        assertThatThrownBy(() -> teams.invite(writer.getId(),owner.getId(),candidate.getEmail(),"member")).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.invite(writer.getId(),owner.getId(),candidate.getEmail(),"administrator")).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.changeMemberRole(writer.getId(),owner.getId(),writer.getId(),"administrator")).isInstanceOf(ResponseStatusException.class);
        teams.invite(writer.getId(),owner.getId(),candidate.getEmail(),role.id());
        assertThat(teams.getTeam(writer.getId(),owner.getId()).invitations()).hasSize(1);
    }

    @Test void readOnlyRoleBlocksWritesWorkAndInvitationEscalationUsingExistingToken() throws Exception {
        User owner = user(), reader = user();
        teamPlan(owner);
        var role = teams.saveRole(owner.getId(), owner.getId(), null, "Observer", Set.of(TeamPermission.PROJECT_READ));
        membership(owner, reader, role.id());
        Project project = project(owner);
        String bearer = "Bearer " + jwt.generateToken(reader.getId(), reader.getEmail());
        http.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer)).andExpect(status().isOk());
        for (String suffix : new String[]{"/research", "/reply-synthesis", "/validation-board-runs", "/autonomous/start", "/campaigns/x/dispatch", "/campaigns/x/approve"})
            http.perform(post("/api/projects/" + project.getId() + suffix).header("Authorization", bearer).contentType("application/json").content("{}"))
                    .andExpect(status().isForbidden());
        http.perform(patch("/api/projects/" + project.getId()).header("Authorization", bearer).contentType("application/json").content("{\"name\":\"Changed\"}"))
                .andExpect(status().isForbidden());
        http.perform(put("/api/projects/" + project.getId() + "/campaigns/x/tracking").header("Authorization", bearer).contentType("application/json").content("{\"enabled\":true}"))
                .andExpect(status().isForbidden());
        assertThatThrownBy(() -> projectService.createHypothesis(reader.getId(), project.getId(), null)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> projectService.runResearch(reader.getId(), project.getId())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> board.start(reader.getId(), project.getId(), "read-only", null, null)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.invite(reader.getId(), owner.getId(), user().getEmail(), "administrator")).isInstanceOf(ResponseStatusException.class);
        teams.changeMemberRole(owner.getId(), owner.getId(), reader.getId(), "administrator");
        http.perform(patch("/api/projects/" + project.getId()).header("Authorization", bearer).contentType("application/json").content("{\"name\":\"Changed\"}"))
                .andExpect(status().isOk());
        teams.changeMemberRole(owner.getId(), owner.getId(), reader.getId(), role.id());
        http.perform(patch("/api/projects/" + project.getId()).header("Authorization", bearer).contentType("application/json").content("{\"name\":\"Changed again\"}"))
                .andExpect(status().isForbidden());
        teams.removeMember(owner.getId(), reader.getId());
        http.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer)).andExpect(status().isNotFound());
    }

    @Test void administratorsManageMembersButCannotPromoteSelfManagePeersOrOwnerOperations() {
        User owner=user(), admin=user(), member=user(), peer=user(), outsider=user();
        teamPlan(owner);
        membership(owner,admin,"administrator"); membership(owner,peer,"administrator"); membership(owner,member,"member");
        Project project=project(owner);
        assertThat(teams.getTeam(admin.getId(),owner.getId()).role()).isEqualTo("administrator");
        assertThatThrownBy(() -> teams.changeMemberRole(admin.getId(),owner.getId(),admin.getId(),"member")).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.changeMemberRole(admin.getId(),owner.getId(),member.getId(),"administrator")).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.removeMember(admin.getId(),owner.getId(),peer.getId())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.saveRole(admin.getId(),owner.getId(),null,"Escalation",Set.of(TeamPermission.PROJECT_READ))).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> access.requireProjectOwner(admin.getId(),project.getId())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> projectService.deleteProject(admin.getId(),project.getId())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.changeMemberRole(outsider.getId(),owner.getId(),member.getId(),"member")).isInstanceOf(ResponseStatusException.class);
        teams.removeMember(admin.getId(),owner.getId(),member.getId());
        assertThat(access.canAccessProject(member.getId(),project.getId())).isFalse();
    }

    @Test void invitationsRetainRolesAndDefinitionsAreScopedAndCannotBeDeletedWhileUsed() {
        User owner=user(), other=user(), joined=user(); teamPlan(owner);teamPlan(other);
        var role=teams.saveRole(owner.getId(),owner.getId(),null,"Research",Set.of(TeamPermission.PROJECT_READ,TeamPermission.RESEARCH_RUN));
        assertThatThrownBy(() -> teams.saveRole(owner.getId(),owner.getId(),null,"No read",Set.of(TeamPermission.PROJECT_WRITE))).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.invite(other.getId(),other.getId(),joined.getEmail(),role.id())).isInstanceOf(ResponseStatusException.class);
        var invite=teams.invite(owner.getId(),owner.getId(),joined.getEmail(),role.id());
        var links=org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(joined.getEmail()),anyString(),links.capture());
        assertThatThrownBy(() -> teams.deleteRole(owner.getId(),owner.getId(),role.id())).isInstanceOf(ResponseStatusException.class);
        var accepted=teams.accept(joined.getId(),links.getValue().split("token=")[1]);
        assertThat(accepted.role()).isEqualTo(role.id());
        assertThat(accepted.permissions()).containsExactlyInAnyOrder(TeamPermission.PROJECT_READ,TeamPermission.RESEARCH_RUN);
        assertThat(invitations.findById(invite.id()).orElseThrow().getRoleKey()).isEqualTo(role.id());
        assertThatThrownBy(() -> teams.deleteRole(owner.getId(),owner.getId(),role.id())).isInstanceOf(ResponseStatusException.class);
        teams.saveRole(owner.getId(),owner.getId(),role.id(),"Observer",Set.of(TeamPermission.PROJECT_READ));
        assertThat(access.permissions(joined.getId(),owner.getId())).containsExactly(TeamPermission.PROJECT_READ);
        teams.changeMemberRole(owner.getId(),owner.getId(),joined.getId(),"member");
        teams.deleteRole(owner.getId(),owner.getId(),role.id());
        assertThat(access.permissions(joined.getId(),owner.getId())).contains(TeamPermission.PROJECT_WRITE,TeamPermission.BOARD_RUN,TeamPermission.OUTREACH_SEND).doesNotContain(TeamPermission.TEAM_MANAGE);
    }

    @Test void customDomainEndpointsEnforceTeamPermissionsForObserverMemberAndOutsider() throws Exception {
        User owner = user(), observer = user(), member = user(), outsider = user();
        teamPlan(owner);
        var observerRole = teams.saveRole(owner.getId(), owner.getId(), null, "Observer", Set.of(TeamPermission.PROJECT_READ));
        membership(owner, observer, observerRole.id());
        membership(owner, member, "member");
        Project project = project(owner);

        String observerBearer = "Bearer " + jwt.generateToken(observer.getId(), observer.getEmail());
        String memberBearer = "Bearer " + jwt.generateToken(member.getId(), member.getEmail());
        String outsiderBearer = "Bearer " + jwt.generateToken(outsider.getId(), outsider.getEmail());

        // Case A: Invited team member with TeamPermission.PROJECT_READ (e.g. role "Observer")
        http.perform(get("/api/projects/" + project.getId() + "/domains").header("Authorization", observerBearer))
                .andExpect(status().isOk());
        http.perform(post("/api/projects/" + project.getId() + "/domains")
                .header("Authorization", observerBearer)
                .contentType("application/json")
                .content("{\"domain\":\"validate.example.org\"}"))
                .andExpect(status().isForbidden());

        // Case B: Invited team member with TeamPermission.PROJECT_WRITE (e.g. role "member")
        http.perform(get("/api/projects/" + project.getId() + "/domains").header("Authorization", memberBearer))
                .andExpect(status().isOk());
        http.perform(post("/api/projects/" + project.getId() + "/domains")
                .header("Authorization", memberBearer)
                .contentType("application/json")
                .content("{\"domain\":\"validate.example.org\"}"))
                .andExpect(status().isCreated());

        // Case C: Outsider user (not a team member)
        http.perform(get("/api/projects/" + project.getId() + "/domains").header("Authorization", outsiderBearer))
                .andExpect(status().isNotFound());
        http.perform(post("/api/projects/" + project.getId() + "/domains")
                .header("Authorization", outsiderBearer)
                .contentType("application/json")
                .content("{\"domain\":\"outsider.example.org\"}"))
                .andExpect(status().isNotFound());
    }

    private User user() {
        User u=new User();u.setEmail(UUID.randomUUID()+"@example.test");u.setName("Test user");u.setPassword("unused-test-password");return users.saveAndFlush(u);
    }
    private void teamPlan(User owner) { Subscription s=new Subscription();s.setUserId(owner.getId());s.setTier("team");subscriptions.saveAndFlush(s); }
    private void membership(User owner,User member,String role) { TeamMembership m=new TeamMembership();m.setOwnerUserId(owner.getId());m.setMemberUserId(member.getId());m.setRoleKey(role);memberships.saveAndFlush(m); }
    private Project project(User owner) { return projects.findById(projectService.createProject(owner.getId(),new ProjectDraftReq("Role test","Founders","b2b_saas")).id()).orElseThrow(); }
}
