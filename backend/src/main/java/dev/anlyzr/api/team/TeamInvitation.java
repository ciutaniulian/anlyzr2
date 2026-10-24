package dev.anlyzr.api.team;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "team_invitations")
public class TeamInvitation {
    @Id private String id;
    @Column(name = "owner_user_id", nullable = false) private String ownerUserId;
    @Column(nullable = false) private String email;
    @Column(name = "token_hash", nullable = false, unique = true, length = 64) private String tokenHash;
    @Column(nullable = false) private String status = "pending";
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "expires_at", nullable = false) private Instant expiresAt;
    @Column(name = "accepted_at") private Instant acceptedAt;
    @Column(name = "role_key", nullable = false) private String roleKey = "member";
    public String getRoleKey() { return roleKey; }
    public void setRoleKey(String value) { roleKey = value; }
    @PrePersist void prepare() { if (id == null) id = IdGenerator.newId(); if (createdAt == null) createdAt = Instant.now(); }
    public String getId() { return id; }
    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String value) { ownerUserId = value; }
    public String getEmail() { return email; }
    public void setEmail(String value) { email = value; }
    public String getTokenHash() { return tokenHash; }
    public void setTokenHash(String value) { tokenHash = value; }
    public String getStatus() { return status; }
    public void setStatus(String value) { status = value; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant value) { expiresAt = value; }
    public Instant getAcceptedAt() { return acceptedAt; }
    public void setAcceptedAt(Instant value) { acceptedAt = value; }
}
