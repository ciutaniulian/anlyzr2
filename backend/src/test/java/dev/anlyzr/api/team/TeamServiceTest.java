package dev.anlyzr.api.team;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TeamServiceTest {
    @Mock private TeamAccessService access;
    @Mock private TeamMembershipRepository memberships;
    @Mock private TeamInvitationRepository invitations;
    @Mock private UserRepository users;
    @Mock private SubscriptionRepository subscriptions;
    @Mock private EmailService email;
    @Mock private EmailProperties emailProperties;
    @Mock private EntityManager entityManager;
    @Mock private OperationalAuditService audit;
    @Mock private TeamRoleRepository roles;

    @Test
    void concurrentAcceptanceOfAnotherInvitationReturnsConflictInsteadOfServerError() {
        TeamService service = new TeamService(access, memberships, invitations, users, subscriptions, email, emailProperties, entityManager, audit, roles);
        TeamInvitation invitation = new TeamInvitation();
        invitation.setOwnerUserId("owner");
        invitation.setEmail("member@example.test");
        invitation.setStatus("pending");
        invitation.setExpiresAt(Instant.now().plusSeconds(60));
        User member = new User();
        member.setId("member");
        member.setEmail("member@example.test");

        when(invitations.findByTokenHash(anyString())).thenReturn(Optional.of(invitation));
        when(entityManager.find(User.class, "owner", LockModeType.PESSIMISTIC_WRITE)).thenReturn(new User());
        when(invitations.findByIdAndOwnerUserId(null, "owner")).thenReturn(Optional.of(invitation));
        when(users.findById("member")).thenReturn(Optional.of(member));
        when(access.isActiveTeam("owner")).thenReturn(true);
        when(access.rolePermissions("owner", "member")).thenReturn(java.util.Set.of(TeamPermission.PROJECT_READ));
        when(memberships.findByOwnerUserIdAndMemberUserId("owner", "member")).thenReturn(Optional.empty());
        when(memberships.saveAndFlush(any(TeamMembership.class)))
                .thenThrow(new DataIntegrityViolationException("unique membership"));

        assertThatThrownBy(() -> service.accept("member", "a".repeat(43)))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode())
                        .isEqualTo(HttpStatus.CONFLICT));
    }
}
