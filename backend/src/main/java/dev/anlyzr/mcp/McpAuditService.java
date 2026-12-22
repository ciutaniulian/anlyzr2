package dev.anlyzr.mcp;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Persist access events without credentials, request bodies, or tool arguments. */
@Service
public class McpAuditService {
    private final McpAuditEventRepository events;
    private final int retentionDays;

    public McpAuditService(McpAuditEventRepository events,
                           @Value("${anlyzr.mcp.audit.retention-days:90}") int retentionDays) {
        if (retentionDays < 1 || retentionDays > 3650) {
            throw new IllegalArgumentException("MCP audit retention must be between 1 and 3650 days");
        }
        this.events = events;
        this.retentionDays = retentionDays;
    }

    /** Delete one bounded batch each minute so retention cannot hold a large table lock. */
    @Scheduled(fixedDelayString = "${anlyzr.mcp.audit.cleanup-ms:60000}", initialDelayString = "${anlyzr.mcp.audit.cleanup-ms:60000}")
    @Transactional
    public void purgeExpired() {
        Instant cutoff = Instant.now().minus(Duration.ofDays(retentionDays));
        List<String> ids = events.findExpiredIds(cutoff, PageRequest.of(0, 500));
        if (!ids.isEmpty()) events.deleteAllByIdInBatch(ids);
    }

    @Transactional
    public void tokenIssued(String userId, String tokenId) {
        record(userId, tokenId, null, "TOKEN_ISSUED", null);
    }

    @Transactional
    public void deviceChallengeApproved(String userId, String challengeId) {
        record(userId, null, null, "DEVICE_AUTH_APPROVED", null);
    }

    @Transactional
    public void deviceChallengeDenied(String userId, String challengeId) {
        record(userId, null, null, "DEVICE_AUTH_DENIED", null);
    }

    @Transactional
    public void deviceChallengeRedeemed(String userId, String tokenId) {
        record(userId, tokenId, null, "DEVICE_AUTH_REDEEMED", null);
    }

    @Transactional
    public void tokenRevoked(String userId, String tokenId) {
        record(userId, tokenId, null, "TOKEN_REVOKED", null);
    }

    @Transactional
    public void sessionAttempted(String userId, String tokenId) {
        record(userId, tokenId, null, "SESSION_ATTEMPTED", null);
    }

    @Transactional
    public void toolAttempted(McpSession session, String toolName) {
        String safeName = toolName != null && toolName.matches("[A-Za-z0-9_:-]{1,100}")
                ? toolName : "invalid_or_oversized";
        record(session.getUserId(), session.getTokenId(), session.getSessionId(), "TOOL_ATTEMPTED", safeName);
    }

    private void record(String userId, String tokenId, String sessionId, String eventType, String toolName) {
        McpAuditEvent event = new McpAuditEvent();
        event.setUserId(userId);
        event.setTokenId(tokenId);
        event.setSessionId(sessionId);
        event.setEventType(eventType);
        event.setToolName(toolName);
        events.saveAndFlush(event);
    }
}
