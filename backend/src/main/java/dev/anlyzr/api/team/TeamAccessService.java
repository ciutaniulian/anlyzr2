package dev.anlyzr.api.team;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.Set;
import java.util.EnumSet;

/** Checks current membership and current owner plan on each project request. */
@Service
public class TeamAccessService {
    private final ProjectRepository projects;
    private final TeamMembershipRepository memberships;
    private final SubscriptionRepository subscriptions;
    private final TeamRoleRepository roles;

    public TeamAccessService(ProjectRepository projects, TeamMembershipRepository memberships,
                             SubscriptionRepository subscriptions, TeamRoleRepository roles) {
        this.projects = projects;
        this.memberships = memberships;
        this.subscriptions = subscriptions;
        this.roles = roles;
    }

    public boolean isActiveTeam(String ownerUserId) {
        return subscriptions.findByUserId(ownerUserId)
                .map(subscription -> "team".equalsIgnoreCase(subscription.getTier())
                        && (subscription.getStripeStatus() == null
                            || "active".equalsIgnoreCase(subscription.getStripeStatus())
                            || "trialing".equalsIgnoreCase(subscription.getStripeStatus())))
                .orElse(false);
    }

    public boolean canAccessProject(String actorUserId, String projectId) {
        return projects.findById(projectId)
                .map(project -> canAccessOwner(actorUserId, project.getUserId()))
                .orElse(false);
    }

    public boolean canAccessOwner(String actorUserId, String ownerUserId) {
        if (actorUserId == null || ownerUserId == null) return false;
        if (ownerUserId.equals(actorUserId)) return true;
        return isActiveTeam(ownerUserId)
                && memberships.findByOwnerUserIdAndMemberUserId(ownerUserId, actorUserId)
                    .map(member -> rolePermissions(ownerUserId, member.getRoleKey()).contains(TeamPermission.PROJECT_READ))
                    .orElse(false);
    }

    public Project requireProject(String actorUserId, String projectId) {
        Project project = projects.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        if (!canAccessOwner(actorUserId, project.getUserId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found");
        return project;
    }

    public Project requireProject(String actorId, String projectId, TeamPermission permission) {
        Project project = requireProject(actorId, projectId);
        requirePermission(actorId, project.getUserId(), permission);
        return project;
    }

    public String roleKey(String actorId, String ownerId) {
        if (ownerId.equals(actorId)) return "owner";
        return memberships.findByOwnerUserIdAndMemberUserId(ownerId, actorId)
                .map(TeamMembership::getRoleKey).orElse("");
    }

    public Set<TeamPermission> rolePermissions(String ownerId, String role) {
        if ("owner".equals(role) || "administrator".equals(role)) return EnumSet.allOf(TeamPermission.class);
        if ("member".equals(role)) return EnumSet.complementOf(EnumSet.of(TeamPermission.TEAM_MANAGE));
        return roles.findByIdAndOwnerUserId(role, ownerId).map(TeamRole::getPermissions).orElse(Set.of());
    }

    public Set<TeamPermission> permissions(String actorId, String ownerId) {
        return canAccessOwner(actorId, ownerId) ? rolePermissions(ownerId, roleKey(actorId, ownerId)) : Set.of();
    }

    public void requirePermission(String actorId, String ownerId, TeamPermission permission) {
        if (!canAccessOwner(actorId, ownerId))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
        if (!permissions(actorId, ownerId).contains(permission))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Workspace permission required: " + permission);
    }

    public Project requireProjectOwner(String actorUserId, String projectId) {
        Project project = projects.findByIdAndUserId(projectId, actorUserId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        return project;
    }

    public String billingOwnerId(String actorUserId, String projectId) {
        return requireProject(actorUserId, projectId).getUserId();
    }

    public List<String> activeOwnerIds(String actorUserId) {
        return memberships.findByMemberUserId(actorUserId).stream()
                .map(TeamMembership::getOwnerUserId)
                .distinct().filter(ownerId -> canAccessOwner(actorUserId, ownerId)).toList();
    }
}
