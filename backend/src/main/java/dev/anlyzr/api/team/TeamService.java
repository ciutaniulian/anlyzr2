package dev.anlyzr.api.team;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.EnumSet;

@Service
public class TeamService {
    @org.springframework.beans.factory.annotation.Value("${anlyzr.auth.email-flows-enabled:true}")
    private boolean emailFlowsEnabled = true;
    private static final Logger log = LoggerFactory.getLogger(TeamService.class);
    private static final SecureRandom RANDOM = new SecureRandom();
    private final TeamAccessService access;
    private final TeamMembershipRepository memberships;
    private final TeamInvitationRepository invitations;
    private final UserRepository users;
    private final SubscriptionRepository subscriptions;
    private final EmailService email;
    private final EmailProperties emailProperties;
    private final EntityManager entityManager;
    private final OperationalAuditService audit;
    private final TeamRoleRepository roles;

    public TeamService(TeamAccessService access, TeamMembershipRepository memberships,
                       TeamInvitationRepository invitations, UserRepository users,
                       SubscriptionRepository subscriptions, EmailService email,
                       EmailProperties emailProperties, EntityManager entityManager,
                       OperationalAuditService audit, TeamRoleRepository roles) {
        this.access = access; this.memberships = memberships; this.invitations = invitations;
        this.users = users; this.subscriptions = subscriptions; this.email = email;
        this.emailProperties = emailProperties;
        this.entityManager = entityManager;
        this.audit = audit;
        this.roles = roles;
    }

    public record MemberDto(String userId, String email, String name, String role, Instant joinedAt) {}
    public record InvitationDto(String id, String email, String status, Instant expiresAt, Instant createdAt, String role) {}
    public record RoleDto(String id, String name, Set<TeamPermission> permissions, boolean builtIn) {}
    public record TeamDto(String ownerId, String tier, String role, List<MemberDto> members,
                          List<InvitationDto> invitations, Set<TeamPermission> permissions, List<RoleDto> roles) {}
    public record WorkspaceDto(String ownerId, String ownerName, String tier, String role, Set<TeamPermission> permissions) {}
    public record WorkspacesDto(List<WorkspaceDto> workspaces) {}
    public record PendingDto(List<InvitationDto> invitations) {}

    @Transactional(readOnly = true)
    public TeamDto getTeam(String actorId, String requestedOwnerId) {
        String ownerId = requestedOwnerId == null || requestedOwnerId.isBlank() ? actorId : requestedOwnerId;
        if (!access.canAccessOwner(actorId, ownerId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
        User owner = users.findById(ownerId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found"));
        String tier = subscriptions.findByUserId(ownerId).map(s -> s.getTier()).orElse("free");
        List<MemberDto> memberDtos = new ArrayList<>();
        memberDtos.add(new MemberDto(ownerId, owner.getEmail(), owner.getName(), "owner", owner.getCreatedAt()));
        if (access.isActiveTeam(ownerId)) {
            for (TeamMembership member : memberships.findByOwnerUserId(ownerId)) {
                users.findById(member.getMemberUserId()).ifPresent(user -> memberDtos.add(
                        new MemberDto(user.getId(), user.getEmail(), user.getName(), member.getRoleKey(), member.getJoinedAt())));
            }
        }
        List<InvitationDto> invitationDtos = access.permissions(actorId, ownerId).contains(TeamPermission.TEAM_MANAGE) && access.isActiveTeam(ownerId)
                ? invitations.findByOwnerUserIdOrderByCreatedAtDesc(ownerId).stream().map(this::toDto).toList()
                : List.of();
        return new TeamDto(ownerId, tier, access.roleKey(actorId, ownerId),
                memberDtos, invitationDtos, access.permissions(actorId, ownerId), roleDtos(ownerId));
    }

    @Transactional(readOnly = true)
    public WorkspacesDto workspaces(String actorId) {
        List<WorkspaceDto> result = new ArrayList<>();
        User self = users.findById(actorId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        result.add(new WorkspaceDto(actorId, self.getName(),
                subscriptions.findByUserId(actorId).map(s -> s.getTier()).orElse("free"), "owner", access.permissions(actorId, actorId)));
        for (String ownerId : access.activeOwnerIds(actorId)) {
            users.findById(ownerId).ifPresent(owner -> result.add(new WorkspaceDto(ownerId, owner.getName(), "team", access.roleKey(actorId, ownerId), access.permissions(actorId, ownerId))));
        }
        result.sort(Comparator.comparing(WorkspaceDto::ownerId));
        return new WorkspacesDto(result);
    }

    @Transactional(readOnly = true)
    public PendingDto pending(String actorId) {
        User actor = users.findById(actorId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        List<InvitationDto> pending = invitations.findByEmailAndStatusOrderByCreatedAtDesc(normalizeEmail(actor.getEmail()), "pending")
                .stream().filter(invite -> invite.getExpiresAt().isAfter(Instant.now()))
                .filter(invite -> access.isActiveTeam(invite.getOwnerUserId()))
                .map(this::toDto).toList();
        return new PendingDto(pending);
    }

    @Transactional
    public InvitationDto invite(String ownerId, String rawEmail) {
        return invite(ownerId, ownerId, rawEmail, "member");
    }

    @Transactional
    public InvitationDto invite(String actorId, String ownerId, String rawEmail, String roleKey) {
        if (!emailFlowsEnabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Email invitations are unavailable. Contact the operator for test access.");
        lockOwner(ownerId);
        requireManager(actorId, ownerId);
        requireAssignable(actorId, ownerId, roleKey);
        String address = normalizeEmail(rawEmail);
        User owner = users.findById(ownerId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (address.equals(normalizeEmail(owner.getEmail())))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Owner is already in the workspace");
        users.findByEmail(address).ifPresent(existing -> {
            if (memberships.findByOwnerUserIdAndMemberUserId(ownerId, existing.getId()).isPresent())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "User is already a member");
        });
        if (invitations.countIssuedSince(ownerId, Instant.now().minus(Duration.ofHours(1))) >= 10)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Invitation limit reached");

        byte[] secret = new byte[32]; RANDOM.nextBytes(secret);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(secret);
        TeamInvitation invitation = new TeamInvitation();
        invitation.setOwnerUserId(ownerId);
        invitation.setRoleKey(roleKey);
        invitation.setEmail(address);
        invitation.setTokenHash(hash(token));
        invitation.setExpiresAt(Instant.now().plus(Duration.ofDays(7)));
        invitations.saveAndFlush(invitation);
        auditInvitation(actorId, ownerId, invitation.getId(), "TEAM_INVITATION_ISSUED");
        String link = emailProperties.getAppBaseUrl() + "/team/invite#token=" + token;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() {
                    deliverInvitation(invitation.getId(), address, owner.getName(), link);
                }
            });
        } else {
            deliverInvitation(invitation.getId(), address, owner.getName(), link);
        }
        return toDto(invitation);
    }

    @Transactional(readOnly = true)
    public InvitationDto invitation(String ownerId, String invitationId) {
        return invitations.findById(invitationId)
                .filter(invitation -> access.permissions(ownerId, invitation.getOwnerUserId()).contains(TeamPermission.TEAM_MANAGE))
                .map(this::toDto)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
    }

    private void deliverInvitation(String invitationId, String address, String ownerName, String link) {
        try {
            email.sendTeamInvitationEmail(address, ownerName, link);
        } catch (RuntimeException failure) {
            // The invite transaction has committed. Disable its token in a new transaction so
            // the owner can safely issue a fresh one without exposing the original secret.
            invitations.markDeliveryFailed(invitationId);
            log.warn("Team invitation {} delivery failed ({})", invitationId, failure.getClass().getSimpleName());
        }
    }

    @Transactional
    public TeamDto accept(String actorId, String token) {
        if (token == null || token.length() < 40 || token.length() > 128 || !token.matches("[A-Za-z0-9_-]+"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid invitation");
        TeamInvitation invite = invitations.findByTokenHash(hash(token))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        lockOwner(invite.getOwnerUserId());
        invite = invitations.findByIdAndOwnerUserId(invite.getId(), invite.getOwnerUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        // The first lookup may have cached the invitation before waiting for the owner lock.
        entityManager.refresh(invite, LockModeType.PESSIMISTIC_WRITE);
        User actor = users.findById(actorId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!"pending".equals(invite.getStatus()) || !invite.getExpiresAt().isAfter(Instant.now())
                || !normalizeEmail(actor.getEmail()).equals(invite.getEmail())
                || !access.isActiveTeam(invite.getOwnerUserId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found");
        if (invite.getOwnerUserId().equals(actorId))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Owner cannot join their own workspace");
        if (memberships.findByOwnerUserIdAndMemberUserId(invite.getOwnerUserId(), actorId).isEmpty()) {
            TeamMembership membership = new TeamMembership();
            membership.setOwnerUserId(invite.getOwnerUserId());
            membership.setMemberUserId(actorId);
            if (access.rolePermissions(invite.getOwnerUserId(), invite.getRoleKey()).isEmpty())
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation role no longer exists");
            membership.setRoleKey(invite.getRoleKey());
            try {
                memberships.saveAndFlush(membership);
            } catch (DataIntegrityViolationException exception) {
                // Another invitation for this workspace may have been accepted concurrently.
                // The unique membership constraint is the final concurrency guard.
                throw new ResponseStatusException(HttpStatus.CONFLICT, "User is already a member", exception);
            }
        }
        invite.setStatus("accepted");
        invite.setAcceptedAt(Instant.now());
        auditInvitation(actorId, invite.getOwnerUserId(), invite.getId(), "TEAM_INVITATION_ACCEPTED");
        revokePendingInvitations(actorId, invite.getOwnerUserId(), invite.getEmail());
        return getTeam(actorId, invite.getOwnerUserId());
    }

    @Transactional
    public void revokeInvitation(String actorId, String invitationId) {
        TeamInvitation existing = invitations.findById(invitationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        String ownerId = existing.getOwnerUserId();
        lockOwner(ownerId);
        requireManager(actorId, ownerId);
        TeamInvitation invitation = invitations.findByIdAndOwnerUserId(invitationId, ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        entityManager.refresh(invitation, LockModeType.PESSIMISTIC_WRITE);
        requireAssignable(actorId, ownerId, invitation.getRoleKey());
        if (!"pending".equals(invitation.getStatus()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Invitation is no longer pending");
        invitation.setStatus("revoked");
        auditInvitation(actorId, ownerId, invitationId, "TEAM_INVITATION_REVOKED");
    }

    @Transactional
    public void declineInvitation(String actorId, String token) {
        if (token == null || token.length() < 40 || token.length() > 128 || !token.matches("[A-Za-z0-9_-]+"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid invitation");
        TeamInvitation invitation = invitations.findByTokenHash(hash(token))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        String ownerId = invitation.getOwnerUserId();
        String invitationId = invitation.getId();
        lockOwner(ownerId);
        invitation = invitations.findByIdAndOwnerUserId(invitationId, ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        entityManager.refresh(invitation, LockModeType.PESSIMISTIC_WRITE);
        User actor = users.findById(actorId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!"pending".equals(invitation.getStatus()) ||
                !normalizeEmail(actor.getEmail()).equals(invitation.getEmail()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found");
        invitation.setStatus("declined");
        auditInvitation(actorId, ownerId, invitationId, "TEAM_INVITATION_DECLINED");
    }

    @Transactional
    public void leaveWorkspace(String actorId, String ownerId) {
        if (actorId.equals(ownerId))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Owner cannot leave their workspace");
        lockOwner(ownerId);
        TeamMembership membership = memberships.findByOwnerUserIdAndMemberUserId(ownerId, actorId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Membership not found"));
        User actor = users.findById(actorId).orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        revokePendingInvitations(actorId, ownerId, normalizeEmail(actor.getEmail()));
        memberships.delete(membership);
        audit.record(actorId, null, "TEAM_MEMBER_LEFT", "TEAM_MEMBER", ownerId + "_" + actorId, "SUCCEEDED");
    }

    @Transactional
    public void removeMember(String ownerId, String memberId) {
        removeMember(ownerId, ownerId, memberId);
    }

    @Transactional
    public void removeMember(String actorId, String ownerId, String memberId) {
        lockOwner(ownerId);
        requireManager(actorId, ownerId);
        if (ownerId.equals(memberId)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot remove owner");
        TeamMembership membership = memberships.findByOwnerUserIdAndMemberUserId(ownerId, memberId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
        requireManageableMember(actorId, ownerId, membership);
        users.findById(memberId).ifPresent(member -> revokePendingInvitations(actorId, ownerId, normalizeEmail(member.getEmail())));
        memberships.delete(membership);
        audit.record(actorId, null, "TEAM_MEMBER_REMOVED", "TEAM_MEMBER", ownerId + "_" + memberId, "SUCCEEDED");
    }

    private void revokePendingInvitations(String actorId, String ownerId, String email) {
        for (TeamInvitation invitation : invitations.findByOwnerUserIdAndEmailAndStatus(ownerId, email, "pending")) {
            invitation.setStatus("revoked");
            auditInvitation(actorId, ownerId, invitation.getId(), "TEAM_INVITATION_REVOKED");
        }
    }

    private void auditInvitation(String actorId, String ownerId, String invitationId, String action) {
        audit.record(actorId, null, action, "TEAM_INVITATION", ownerId + "_" + invitationId, "SUCCEEDED");
    }

    private void lockOwner(String ownerId) {
        if (entityManager.find(User.class, ownerId, LockModeType.PESSIMISTIC_WRITE) == null)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
    }

    private void requireTeamOwner(String ownerId) {
        if (!access.isActiveTeam(ownerId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "An active Team subscription is required");
    }

    private void requireManager(String actorId, String ownerId) {
        requireTeamOwner(ownerId);
        access.requirePermission(actorId, ownerId, TeamPermission.TEAM_MANAGE);
    }

    private void requireAssignable(String actorId, String ownerId, String roleKey) {
        if (roleKey == null || "owner".equals(roleKey) || access.rolePermissions(ownerId, roleKey).isEmpty())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a workspace role");
        if (!ownerId.equals(actorId) && ("administrator".equals(roleKey)
                || !access.permissions(actorId, ownerId).containsAll(access.rolePermissions(ownerId, roleKey))))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner can assign administrators or grant additional permissions");
    }

    private void requireManageableMember(String actorId, String ownerId, TeamMembership member) {
        if (actorId.equals(member.getMemberUserId()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Use Leave workspace; your own role cannot be changed");
        requireAssignable(actorId, ownerId, member.getRoleKey());
    }

    private List<RoleDto> roleDtos(String ownerId) {
        List<RoleDto> result = new ArrayList<>();
        result.add(new RoleDto("member", "Member", access.rolePermissions(ownerId, "member"), true));
        result.add(new RoleDto("administrator", "Administrator", access.rolePermissions(ownerId, "administrator"), true));
        roles.findByOwnerUserIdOrderByName(ownerId).forEach(role ->
                result.add(new RoleDto(role.getId(), role.getName(), role.getPermissions(), false)));
        return result;
    }

    @Transactional
    public void changeMemberRole(String actorId, String ownerId, String memberId, String roleKey) {
        lockOwner(ownerId);
        requireManager(actorId, ownerId);
        TeamMembership member = memberships.findByOwnerUserIdAndMemberUserId(ownerId, memberId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Member not found"));
        requireManageableMember(actorId, ownerId, member);
        requireAssignable(actorId, ownerId, roleKey);
        member.setRoleKey(roleKey);
        users.findById(memberId).ifPresent(user -> revokePendingInvitations(actorId, ownerId, normalizeEmail(user.getEmail())));
        audit.record(actorId, null, "TEAM_MEMBER_ROLE_CHANGED", "TEAM_MEMBER", ownerId + "_" + memberId, "SUCCEEDED");
    }

    @Transactional
    public RoleDto saveRole(String actorId, String ownerId, String id, String name, Set<TeamPermission> permissions) {
        lockOwner(ownerId);
        requireRoleOwner(actorId, ownerId);
        if (name == null || name.trim().isEmpty() || name.trim().length() > 60
                || name.trim().equalsIgnoreCase("owner") || name.trim().equalsIgnoreCase("administrator")
                || name.trim().equalsIgnoreCase("member") || permissions == null || permissions.stream().anyMatch(java.util.Objects::isNull)
                || !permissions.contains(TeamPermission.PROJECT_READ))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Role needs a unique name and project read permission");
        if (roles.findByOwnerUserIdOrderByName(ownerId).stream().anyMatch(role ->
                !role.getId().equals(id) && role.getName().equalsIgnoreCase(name.trim())))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Role name is already used");
        TeamRole role = id == null ? new TeamRole() : roles.findByIdAndOwnerUserId(id, ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Role not found"));
        if (id == null && roles.findByOwnerUserIdOrderByName(ownerId).size() >= 20)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A workspace can have at most 20 custom roles");
        role.setOwnerUserId(ownerId);
        role.setName(name.trim());
        role.setPermissions(permissions);
        roles.saveAndFlush(role);
        audit.record(actorId, null, "TEAM_ROLE_SAVED", "TEAM_ROLE", role.getId(), "SUCCEEDED");
        return new RoleDto(role.getId(), role.getName(), role.getPermissions(), false);
    }

    @Transactional
    public void deleteRole(String actorId, String ownerId, String id) {
        lockOwner(ownerId);
        requireRoleOwner(actorId, ownerId);
        TeamRole role = roles.findByIdAndOwnerUserId(id, ownerId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Role not found"));
        if (memberships.findByOwnerUserId(ownerId).stream().anyMatch(member -> id.equals(member.getRoleKey()))
                || invitations.findByOwnerUserIdOrderByCreatedAtDesc(ownerId).stream().anyMatch(invite ->
                    id.equals(invite.getRoleKey()) && "pending".equals(invite.getStatus()) && invite.getExpiresAt().isAfter(Instant.now())))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Reassign members and revoke pending invitations before deleting this role");
        roles.delete(role);
        audit.record(actorId, null, "TEAM_ROLE_DELETED", "TEAM_ROLE", id, "SUCCEEDED");
    }

    private void requireRoleOwner(String actorId, String ownerId) {
        if (!actorId.equals(ownerId))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Only the owner manages custom role definitions");
        requireTeamOwner(ownerId);
    }

    private InvitationDto toDto(TeamInvitation invitation) {
        return new InvitationDto(invitation.getId(), invitation.getEmail(), invitation.getStatus(),
                invitation.getExpiresAt(), invitation.getCreatedAt(), invitation.getRoleKey());
    }

    private String normalizeEmail(String email) {
        if (email == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is required");
        String value = email.trim().toLowerCase(Locale.ROOT);
        if (value.length() > 255 || !value.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valid email is required");
        return value;
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
