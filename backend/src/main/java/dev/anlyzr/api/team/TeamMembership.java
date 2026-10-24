package dev.anlyzr.api.team;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "team_memberships", uniqueConstraints = @UniqueConstraint(columnNames = {"owner_user_id", "member_user_id"}))
public class TeamMembership {
    @Id private String id;
    @Column(name = "owner_user_id", nullable = false) private String ownerUserId;
    @Column(name = "member_user_id", nullable = false) private String memberUserId;
    @Column(name = "joined_at", nullable = false) private Instant joinedAt;
    @Column(name = "role_key", nullable = false) private String roleKey = "member";
    public String getRoleKey() { return roleKey; }
    public void setRoleKey(String value) { roleKey = value; }
    @PrePersist void prepare() { if (id == null) id = IdGenerator.newId(); if (joinedAt == null) joinedAt = Instant.now(); }
    public String getId() { return id; }
    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String value) { ownerUserId = value; }
    public String getMemberUserId() { return memberUserId; }
    public void setMemberUserId(String value) { memberUserId = value; }
    public Instant getJoinedAt() { return joinedAt; }
}
