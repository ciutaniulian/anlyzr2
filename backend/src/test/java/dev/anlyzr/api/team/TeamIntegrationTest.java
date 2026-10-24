package dev.anlyzr.api.team;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.controlplane.ControlPlaneService;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@SpringBootTest
@ActiveProfiles("dev")
class TeamIntegrationTest {
    @Autowired private TeamService teams;
    @Autowired private TeamAccessService access;
    @Autowired private ProjectService projectService;
    @Autowired private ValidationBoardService board;
    @Autowired private ControlPlaneService controlPlane;
    @Autowired private LandingPageRepository pages;
    @Autowired private UserRepository users;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private ProjectRepository projects;
    @Autowired private TeamMembershipRepository membershipRepository;
    @Autowired private TeamInvitationRepository invitationRepository;
    @Autowired private PlatformTransactionManager transactionManager;
    @Autowired private JdbcTemplate jdbc;
    @MockBean private EmailService email;

    @Test
    void emailedSecretAndMatchingAccountAreBothRequiredAndReplayFails() {
        User owner = user("Owner");
        User member = user("Member");
        User attacker = user("Attacker");
        teamSubscription(owner);
        Project project = project(owner);

        TeamService.InvitationDto invite = teams.invite(owner.getId(), member.getEmail());
        assertThat(invite.id()).isNotBlank();
        assertThat(invite.toString()).doesNotContain("token=");
        var url = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), url.capture());
        String token = url.getValue().substring(url.getValue().indexOf("token=") + 6);

        assertThatThrownBy(() -> teams.accept(attacker.getId(), token))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(access.canAccessProject(attacker.getId(), project.getId())).isFalse();
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();

        TeamService.TeamDto joined = teams.accept(member.getId(), token);
        assertThat(joined.ownerId()).isEqualTo(owner.getId());
        assertThat(joined.role()).isEqualTo("member");
        assertThat(access.canAccessProject(member.getId(), project.getId())).isTrue();
        assertThat(projectService.getProject(member.getId(), project.getId()).id()).isEqualTo(project.getId());
        assertThat(projectService.listProjects(member.getId(), false)).extracting(p -> p.id()).contains(project.getId());
        assertThatThrownBy(() -> teams.accept(member.getId(), token)).isInstanceOf(ResponseStatusException.class);

        teams.removeMember(owner.getId(), member.getId());
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
        assertThatThrownBy(() -> projectService.getProject(member.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void acceptingOneInvitationInvalidatesOtherTokensForSameMemberEvenAfterRemoval() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);
        Project project = project(owner);

        teams.invite(owner.getId(), member.getEmail());
        teams.invite(owner.getId(), member.getEmail());
        var urls = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email, times(2)).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), urls.capture());
        String firstToken = urls.getAllValues().get(0).split("token=")[1];
        String secondToken = urls.getAllValues().get(1).split("token=")[1];

        teams.accept(member.getId(), firstToken);
        assertThat(access.canAccessProject(member.getId(), project.getId())).isTrue();
        assertThatThrownBy(() -> teams.accept(member.getId(), secondToken))
                .isInstanceOf(ResponseStatusException.class);

        teams.removeMember(owner.getId(), member.getId());
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
        assertThatThrownBy(() -> teams.accept(member.getId(), secondToken))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
    }

    @Test
    void revokedInvitationAndPlanDowngradeBlockMembershipWithoutErasingIt() {
        User owner = user("Owner");
        User member = user("Member");
        User otherOwner = user("Other owner");
        teamSubscription(owner);
        teamSubscription(otherOwner);
        Project project = project(owner);
        TeamService.InvitationDto invitation = teams.invite(owner.getId(), member.getEmail());
        var firstUrl = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), firstUrl.capture());
        String token = firstUrl.getValue().substring(firstUrl.getValue().indexOf("token=") + 6);
        teams.revokeInvitation(owner.getId(), invitation.id());
        assertThatThrownBy(() -> teams.accept(member.getId(), token)).isInstanceOf(ResponseStatusException.class);

        clearInvocations(email);
        teams.invite(owner.getId(), member.getEmail());
        var secondUrl = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), secondUrl.capture());
        teams.accept(member.getId(), secondUrl.getValue().substring(secondUrl.getValue().indexOf("token=") + 6));
        assertThat(access.canAccessProject(member.getId(), project.getId())).isTrue();

        Subscription plan = subscriptions.findByUserId(owner.getId()).orElseThrow();
        plan.setStripeStatus("past_due");
        subscriptions.saveAndFlush(plan);
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
        plan.setStripeStatus("active");
        plan.setTier("builder");
        subscriptions.saveAndFlush(plan);
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
        assertThat(teams.workspaces(member.getId()).workspaces()).noneMatch(w -> w.ownerId().equals(owner.getId()));
        assertThat(access.canAccessProject(otherOwner.getId(), project.getId())).isFalse();
    }

    @Test
    void invitationEmailIsOnlySentAfterItsTransactionCommits() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);

        new TransactionTemplate(transactionManager).executeWithoutResult(status -> {
            teams.invite(owner.getId(), member.getEmail());
            status.setRollbackOnly();
        });

        verify(email, never()).sendTeamInvitationEmail(anyString(), anyString(), anyString());
        assertThat(invitationsFor(owner)).isEmpty();
        assertThat(auditCount(owner.getId(), "TEAM_INVITATION_ISSUED")).isZero();
    }

    @Test
    void teamPermissionChangesHaveMinimalTransactionalAuditTrail() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);

        TeamService.InvitationDto revoked = teams.invite(owner.getId(), member.getEmail());
        assertAudit(owner.getId(), "TEAM_INVITATION_ISSUED", "TEAM_INVITATION", owner.getId() + "_" + revoked.id());
        teams.revokeInvitation(owner.getId(), revoked.id());
        assertAudit(owner.getId(), "TEAM_INVITATION_REVOKED", "TEAM_INVITATION", owner.getId() + "_" + revoked.id());

        clearInvocations(email);
        TeamService.InvitationDto accepted = teams.invite(owner.getId(), member.getEmail());
        var url = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), url.capture());
        teams.accept(member.getId(), url.getValue().split("token=")[1]);
        assertAudit(member.getId(), "TEAM_INVITATION_ACCEPTED", "TEAM_INVITATION", owner.getId() + "_" + accepted.id());
        teams.removeMember(owner.getId(), member.getId());
        assertAudit(owner.getId(), "TEAM_MEMBER_REMOVED", "TEAM_MEMBER", owner.getId() + "_" + member.getId());

        Integer leaked = jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE action LIKE 'TEAM_%' " +
                "AND (resource_id LIKE ? OR resource_id LIKE ?)", Integer.class,
                "%" + member.getEmail() + "%", "%token=%");
        assertThat(leaked).isZero();
    }

    @Test
    void inviteeCanDeclineAndCannotLaterAcceptTheToken() {
        User owner = user("Owner");
        User invitee = user("Invitee");
        User stranger = user("Stranger");
        teamSubscription(owner);
        TeamService.InvitationDto invitation = teams.invite(owner.getId(), invitee.getEmail());
        var url = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(invitee.getEmail()), eq(owner.getName()), url.capture());
        String token = url.getValue().split("token=")[1];

        assertThatThrownBy(() -> teams.declineInvitation(stranger.getId(), token))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(teams.invitation(owner.getId(), invitation.id()).status()).isEqualTo("pending");
        teams.declineInvitation(invitee.getId(), token);
        assertThat(teams.invitation(owner.getId(), invitation.id()).status()).isEqualTo("declined");
        assertThat(teams.pending(invitee.getId()).invitations()).isEmpty();
        assertThatThrownBy(() -> teams.accept(invitee.getId(), token)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> teams.declineInvitation(invitee.getId(), token))
                .isInstanceOf(ResponseStatusException.class);
        assertAudit(invitee.getId(), "TEAM_INVITATION_DECLINED", "TEAM_INVITATION", owner.getId() + "_" + invitation.id());
    }

    @Test
    void memberCanLeaveWorkspaceAndLosesSharedAccess() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);
        Project project = project(owner);
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membershipRepository.saveAndFlush(membership);
        assertThat(access.canAccessProject(member.getId(), project.getId())).isTrue();

        assertThatThrownBy(() -> teams.leaveWorkspace(owner.getId(), owner.getId()))
                .isInstanceOf(ResponseStatusException.class);
        teams.leaveWorkspace(member.getId(), owner.getId());
        assertThat(access.canAccessProject(member.getId(), project.getId())).isFalse();
        assertThat(teams.workspaces(member.getId()).workspaces()).noneMatch(w -> w.ownerId().equals(owner.getId()));
        assertThatThrownBy(() -> teams.leaveWorkspace(member.getId(), owner.getId()))
                .isInstanceOf(ResponseStatusException.class);
        assertAudit(member.getId(), "TEAM_MEMBER_LEFT", "TEAM_MEMBER", owner.getId() + "_" + member.getId());
    }

    private int auditCount(String actorId, String action) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE user_id = ? AND action = ?",
                Integer.class, actorId, action);
    }

    private void assertAudit(String actorId, String action, String type, String resourceId) {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE user_id = ? " +
                        "AND action = ? AND resource_type = ? AND resource_id = ? AND outcome = 'SUCCEEDED'",
                Integer.class, actorId, action, type, resourceId);
        assertThat(count).isEqualTo(1);
    }

    @Test
    void failedDeliveryDisablesTokenAndFreshInvitationCanSucceed() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);
        doThrow(new IllegalStateException("provider unavailable"))
                .doNothing().when(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), anyString());

        TeamService.InvitationDto failed = teams.invite(owner.getId(), member.getEmail());
        var urls = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), urls.capture());
        String failedToken = urls.getValue().split("token=")[1];
        assertThat(teams.invitation(owner.getId(), failed.id()).status()).isEqualTo("delivery_failed");
        assertThat(teams.pending(member.getId()).invitations()).isEmpty();
        assertThatThrownBy(() -> teams.accept(member.getId(), failedToken))
                .isInstanceOf(ResponseStatusException.class);

        TeamService.InvitationDto retry = teams.invite(owner.getId(), member.getEmail());
        var retryUrls = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email, times(2)).sendTeamInvitationEmail(eq(member.getEmail()), eq(owner.getName()), retryUrls.capture());
        String freshToken = retryUrls.getAllValues().get(1).split("token=")[1];
        assertThat(teams.invitation(owner.getId(), retry.id()).status()).isEqualTo("pending");
        assertThat(freshToken).isNotEqualTo(failedToken);
        assertThat(teams.accept(member.getId(), freshToken).role()).isEqualTo("member");
    }

    @Test
    void memberCanCreateInSharedWorkspaceUsingOwnersCredits() {
        User owner = user("Owner");
        User member = user("Member");
        Subscription ownerPlan = teamSubscription(owner);
        Subscription memberPlan = subscriptions.saveAndFlush(personalSubscription(member));
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membershipRepository.saveAndFlush(membership);

        var created = projectService.createProject(member.getId(),
                new ProjectDraftReq("A shared idea", "Operators", "b2b_saas", null, null,
                        null, null, null, null, null, owner.getId()));

        assertThat(created.workspaceOwnerId()).isEqualTo(owner.getId());
        assertThat(created.effectiveTier()).isEqualTo("team");
        assertThat(projects.findById(created.id()).orElseThrow().getUserId()).isEqualTo(owner.getId());
        assertThat(projectService.getProject(owner.getId(), created.id()).id()).isEqualTo(created.id());
        assertThat(projectService.listProjects(member.getId(), false)).extracting(p -> p.id()).contains(created.id());
        assertThat(subscriptions.findById(ownerPlan.getId()).orElseThrow().getCreditsRemaining()).isEqualTo(24);
        assertThat(subscriptions.findById(memberPlan.getId()).orElseThrow().getCreditsRemaining()).isEqualTo(25);
    }

    @Test
    void sharedCreationRequiresCurrentMembershipAndActiveOwnerTeamPlan() {
        User owner = user("Owner");
        User member = user("Member");
        User outsider = user("Outsider");
        Subscription ownerPlan = teamSubscription(owner);
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membershipRepository.saveAndFlush(membership);
        ProjectDraftReq shared = sharedDraft(owner.getId());
        long projectCount = projects.count();

        assertThatThrownBy(() -> projectService.createProject(outsider.getId(), shared))
                .isInstanceOf(ResponseStatusException.class);
        ownerPlan.setStripeStatus("past_due");
        subscriptions.saveAndFlush(ownerPlan);
        assertThatThrownBy(() -> projectService.createProject(member.getId(), shared))
                .isInstanceOf(ResponseStatusException.class);
        ownerPlan.setStripeStatus("active");
        subscriptions.saveAndFlush(ownerPlan);
        membershipRepository.deleteById(membership.getId());
        assertThatThrownBy(() -> projectService.createProject(member.getId(), shared))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(projects.count()).isEqualTo(projectCount);
        assertThat(subscriptions.findById(ownerPlan.getId()).orElseThrow().getCreditsRemaining()).isEqualTo(25);
    }

    @Test
    void defaultCreationStaysPersonalAndSharedCreationRollsBackWhenOwnerHasNoCredits() {
        User owner = user("Owner");
        User member = user("Member");
        Subscription ownerPlan = teamSubscription(owner);
        Subscription memberPlan = subscriptions.saveAndFlush(personalSubscription(member));
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membershipRepository.saveAndFlush(membership);

        var personal = projectService.createProject(member.getId(),
                new ProjectDraftReq("A personal idea", "Operators", "b2b_saas"));
        assertThat(projects.findById(personal.id()).orElseThrow().getUserId()).isEqualTo(member.getId());
        assertThat(subscriptions.findById(memberPlan.getId()).orElseThrow().getCreditsRemaining()).isEqualTo(24);
        assertThat(subscriptions.findById(ownerPlan.getId()).orElseThrow().getCreditsRemaining()).isEqualTo(25);

        ownerPlan.setCreditsRemaining(0);
        subscriptions.saveAndFlush(ownerPlan);
        long projectCount = projects.count();
        assertThatThrownBy(() -> projectService.createProject(member.getId(), sharedDraft(owner.getId())))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(projects.count()).isEqualTo(projectCount);
        assertThat(subscriptions.findById(ownerPlan.getId()).orElseThrow().getCreditsRemaining()).isZero();
    }

    @Test
    void memberUsesOwnerEntitlementAndSharedRunsButCannotDeleteProject() {
        User owner = user("Owner");
        User member = user("Member");
        teamSubscription(owner);
        Project project = project(owner);
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        membershipRepository.saveAndFlush(membership);
        assertThat(projectService.getProject(member.getId(), project.getId()).effectiveTier()).isEqualTo("team");
        assertThat(projectService.listProjects(member.getId(), false)).filteredOn(p -> p.id().equals(project.getId()))
                .extracting(p -> p.effectiveTier()).containsExactly("team");

        LandingPage page = new LandingPage();
        page.setProjectId(project.getId());
        page.setHypothesis("Will operators join?");
        page.setAudience("Operators");
        page.setHeadline("Join the waitlist");
        pages.saveAndFlush(page);
        projectService.publishLandingPage(member.getId(), project.getId(), page.getId());
        assertThat(pages.findById(page.getId()).orElseThrow().getState()).isEqualTo("published");

        String memberBoardKey = "member-board-" + UUID.randomUUID();
        var ownerRun = board.start(owner.getId(), project.getId(), "owner-" + UUID.randomUUID(), null, null);
        board.start(member.getId(), project.getId(), memberBoardKey, null, null);
        assertThat(board.snapshot(member.getId(), project.getId(), ownerRun.getId()).tasks()).isNotEmpty();
        assertThat(board.latest(member.getId(), project.getId())).isPresent();
        String memberControlKey = "member-control-" + UUID.randomUUID();
        var memberRun = controlPlane.start(member.getId(), project.getId(), memberControlKey, null, null, null);
        assertThat(controlPlane.get(owner.getId(), project.getId(), memberRun.getId())).isNotNull();
        assertThatThrownBy(() -> projectService.deleteProject(member.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class);

        membershipRepository.deleteById(membership.getId());
        assertThatThrownBy(() -> board.snapshot(member.getId(), project.getId(), ownerRun.getId()))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> board.latest(member.getId(), project.getId()))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> controlPlane.get(member.getId(), project.getId(), memberRun.getId()))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> board.start(member.getId(), project.getId(), memberBoardKey, null, null))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> controlPlane.start(member.getId(), project.getId(), memberControlKey, null, null, null))
                .isInstanceOf(ResponseStatusException.class);
    }

    private User user(String name) {
        User user = new User();
        user.setName(name);
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("test-password");
        return users.saveAndFlush(user);
    }

    private Subscription teamSubscription(User user) {
        Subscription plan = new Subscription();
        plan.setUserId(user.getId());
        plan.setTier("team");
        return subscriptions.saveAndFlush(plan);
    }

    private Subscription personalSubscription(User user) {
        Subscription plan = new Subscription();
        plan.setUserId(user.getId());
        return plan;
    }

    private ProjectDraftReq sharedDraft(String ownerId) {
        return new ProjectDraftReq("A shared idea", "Operators", "b2b_saas", null, null,
                null, null, null, null, null, ownerId);
    }

    private Project project(User owner) {
        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Shared project");
        project.setOriginalIdea("Verify workspace access");
        project.setTargetCustomer("Operators");
        return projects.saveAndFlush(project);
    }

    private java.util.List<TeamInvitation> invitationsFor(User owner) {
        return invitationRepository.findByOwnerUserIdOrderByCreatedAtDesc(owner.getId());
    }
}
