package dev.anlyzr.domain.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "mcp_device_auth_challenges")
public class McpDeviceAuthChallenge {
    @Id
    private String id;

    @Column(name = "device_code_hash", nullable = false, unique = true, length = 64)
    private String deviceCodeHash;

    @Column(name = "user_code", nullable = false, unique = true, length = 32)
    private String userCode;

    @Column(name = "client_name", nullable = false, length = 120)
    private String clientName;

    @Column(name = "requested_scopes", nullable = false, length = 255)
    private String requestedScopes;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(name = "approved_by_user_id", length = 36)
    private String approvedByUserId;

    @Column(name = "issued_token_id", length = 36)
    private String issuedTokenId;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "redeemed_at")
    private Instant redeemedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getDeviceCodeHash() { return deviceCodeHash; }
    public void setDeviceCodeHash(String deviceCodeHash) { this.deviceCodeHash = deviceCodeHash; }

    public String getUserCode() { return userCode; }
    public void setUserCode(String userCode) { this.userCode = userCode; }

    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }

    public String getRequestedScopes() { return requestedScopes; }
    public void setRequestedScopes(String requestedScopes) { this.requestedScopes = requestedScopes; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getApprovedByUserId() { return approvedByUserId; }
    public void setApprovedByUserId(String approvedByUserId) { this.approvedByUserId = approvedByUserId; }

    public String getIssuedTokenId() { return issuedTokenId; }
    public void setIssuedTokenId(String issuedTokenId) { this.issuedTokenId = issuedTokenId; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }

    public Instant getRedeemedAt() { return redeemedAt; }
    public void setRedeemedAt(Instant redeemedAt) { this.redeemedAt = redeemedAt; }
}
