package dev.anlyzr.api.team;

import dev.anlyzr.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/team")
public class TeamController {
    private final TeamService teams;
    private final TeamAccessService access;
    public TeamController(TeamService teams, TeamAccessService access) { this.teams = teams; this.access = access; }

    public record ProjectAccessDto(String projectId, boolean owner, java.util.Set<TeamPermission> permissions) {}
    @GetMapping("/projects/{projectId}/access")
    public ProjectAccessDto projectAccess(@AuthenticationPrincipal AuthenticatedUser actor, @PathVariable String projectId) {
        var project = access.requireProject(actor.userId(), projectId);
        return new ProjectAccessDto(projectId, actor.userId().equals(project.getUserId()), access.permissions(actor.userId(), project.getUserId()));
    }

    public record InviteRequest(String email, String ownerId, String role) {}
    public record MemberRoleRequest(String ownerId, String role) {}
    public record RoleRequest(String ownerId, String name, java.util.Set<TeamPermission> permissions) {}
    public record AcceptRequest(String token) {}

    @GetMapping
    public TeamService.TeamDto get(@AuthenticationPrincipal AuthenticatedUser user,
                                   @RequestParam(name = "ownerId", required = false) String ownerId) {
        return teams.getTeam(user.userId(), ownerId);
    }

    @GetMapping("/workspaces")
    public TeamService.WorkspacesDto workspaces(@AuthenticationPrincipal AuthenticatedUser user) {
        return teams.workspaces(user.userId());
    }

    @GetMapping("/invitations/pending")
    public TeamService.PendingDto pending(@AuthenticationPrincipal AuthenticatedUser user) {
        return teams.pending(user.userId());
    }

    @PostMapping("/invitations")
    public ResponseEntity<TeamService.InvitationDto> invite(@AuthenticationPrincipal AuthenticatedUser user,
                                                             @RequestBody InviteRequest request) {
        TeamService.InvitationDto created = teams.invite(user.userId(), owner(user, request.ownerId()), request.email(), request.role() == null ? "member" : request.role());
        return ResponseEntity.status(HttpStatus.CREATED).body(teams.invitation(user.userId(), created.id()));
    }

    @PostMapping("/invitations/accept")
    public TeamService.TeamDto accept(@AuthenticationPrincipal AuthenticatedUser user,
                                      @RequestBody AcceptRequest request) {
        return teams.accept(user.userId(), request.token());
    }

    @DeleteMapping("/invitations/{id}")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id) {
        teams.revokeInvitation(user.userId(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/invitations/decline")
    public ResponseEntity<Void> decline(@AuthenticationPrincipal AuthenticatedUser user, @RequestBody AcceptRequest request) {
        teams.declineInvitation(user.userId(), request.token());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/workspaces/{ownerId}/leave")
    public ResponseEntity<Void> leave(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String ownerId) {
        teams.leaveWorkspace(user.userId(), ownerId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/members/{id}")
    public ResponseEntity<Void> remove(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
                                       @RequestParam(required = false) String ownerId) {
        teams.removeMember(user.userId(), owner(user, ownerId), id);
        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/members/{id}/role")
    public ResponseEntity<Void> role(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
                                     @RequestBody MemberRoleRequest request) {
        teams.changeMemberRole(user.userId(), owner(user, request.ownerId()), id, request.role());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/roles")
    public ResponseEntity<TeamService.RoleDto> createRole(@AuthenticationPrincipal AuthenticatedUser user,
                                                         @RequestBody RoleRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(teams.saveRole(user.userId(), owner(user, request.ownerId()), null, request.name(), request.permissions()));
    }

    @PutMapping("/roles/{id}")
    public TeamService.RoleDto updateRole(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
                                          @RequestBody RoleRequest request) {
        return teams.saveRole(user.userId(), owner(user, request.ownerId()), id, request.name(), request.permissions());
    }

    @DeleteMapping("/roles/{id}")
    public ResponseEntity<Void> deleteRole(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String id,
                                           @RequestParam(required = false) String ownerId) {
        teams.deleteRole(user.userId(), owner(user, ownerId), id);
        return ResponseEntity.noContent().build();
    }

    private String owner(AuthenticatedUser user, String ownerId) {
        return ownerId == null || ownerId.isBlank() ? user.userId() : ownerId;
    }
}
