package dev.anlyzr.api.team;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

@Entity
@Table(name = "team_roles")
public class TeamRole {
    @Id private String id;
    @Column(name = "owner_user_id", nullable = false) private String ownerUserId;
    @Column(nullable = false, length = 60) private String name;
    @Column(nullable = false, length = 255) private String permissions;
    @PrePersist void prepare() { if (id == null) id = IdGenerator.newId(); }
    public String getId() { return id; }
    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String value) { ownerUserId = value; }
    public String getName() { return name; }
    public void setName(String value) { name = value; }
    public Set<TeamPermission> getPermissions() {
        return Arrays.stream(permissions.split(",")).map(TeamPermission::valueOf).collect(Collectors.toSet());
    }
    public void setPermissions(Set<TeamPermission> value) {
        permissions = value.stream().map(Enum::name).sorted().collect(Collectors.joining(","));
    }
}
