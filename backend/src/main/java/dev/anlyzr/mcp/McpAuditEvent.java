package dev.anlyzr.mcp;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "mcp_audit_events")
public class McpAuditEvent {
    @Id private String id;
    @Column(name = "user_id", nullable = false) private String userId;
    @Column(name = "token_id") private String tokenId;
    @Column(name = "session_id", length = 48) private String sessionId;
    @Column(name = "event_type", nullable = false, length = 32) private String eventType;
    @Column(name = "tool_name", length = 100) private String toolName;
    @Column(name = "created_at", nullable = false) private Instant createdAt;

    @PrePersist void create() {
        if (id == null) id = java.util.UUID.randomUUID().toString();
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getId() { return id; }
    public String getUserId() { return userId; }
    public String getTokenId() { return tokenId; }
    public String getSessionId() { return sessionId; }
    public String getEventType() { return eventType; }
    public String getToolName() { return toolName; }
    public Instant getCreatedAt() { return createdAt; }
    public void setUserId(String userId) { this.userId = userId; }
    public void setTokenId(String tokenId) { this.tokenId = tokenId; }
    public void setSessionId(String sessionId) { this.sessionId = sessionId; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public void setToolName(String toolName) { this.toolName = toolName; }
}
