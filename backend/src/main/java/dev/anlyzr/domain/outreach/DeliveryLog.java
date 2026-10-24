package dev.anlyzr.domain.outreach;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

/**
 * Per-recipient delivery record for an outreach campaign dispatch.
 * Tracks delivery status, retry attempts, idempotency, and engagement metrics.
 */
@Entity
@Table(
    name = "outreach_delivery_log",
    uniqueConstraints = @UniqueConstraint(name = "uq_delivery_idempotency_key", columnNames = "idempotency_key")
)
public class DeliveryLog {

    public enum Status {
        queued, sending, sent, uncertain, failed, bounced, opened, clicked
    }

    @Id
    private String id;

    @Column(name = "outreach_message_id", nullable = false)
    private String outreachMessageId;

    @Column(name = "campaign_id", nullable = false)
    private String campaignId;

    @Column(name = "project_id", nullable = false)
    private String projectId;

    @Column(name = "to_email", nullable = false, length = 500)
    private String toEmail;

    @Column(name = "approved_subject", columnDefinition = "TEXT")
    private String approvedSubject;
    @Column(name = "approved_body", columnDefinition = "TEXT")
    private String approvedBody;

    @Column(nullable = false)
    @Enumerated(EnumType.STRING)
    private Status status = Status.queued;

    /** SHA-256 of (campaignId + prospectId + messageId) — prevents duplicate sends. */
    @Column(name = "idempotency_key", nullable = false, unique = true, length = 128)
    private String idempotencyKey;

    /** Provider used: smtp, sendgrid, console */
    @Column(length = 50)
    private String provider;

    @Column(name = "attempt_count", nullable = false)
    private int attemptCount = 0;

    @Column(name = "confirmed_not_sent", nullable = false)
    private boolean confirmedNotSent;

    @Column(name = "last_attempted_at")
    private Instant lastAttemptedAt;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "open_count", nullable = false)
    private int openCount = 0;

    @Column(name = "click_count", nullable = false)
    private int clickCount = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    // ---- Getters & Setters ----

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getOutreachMessageId() { return outreachMessageId; }
    public void setOutreachMessageId(String outreachMessageId) { this.outreachMessageId = outreachMessageId; }

    public String getCampaignId() { return campaignId; }
    public void setCampaignId(String campaignId) { this.campaignId = campaignId; }

    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }

    public String getToEmail() { return toEmail; }
    public void setToEmail(String toEmail) { this.toEmail = toEmail; }
    public String getApprovedSubject() { return approvedSubject; }
    public void setApprovedSubject(String value) { approvedSubject = value; }
    public String getApprovedBody() { return approvedBody; }
    public void setApprovedBody(String value) { approvedBody = value; }

    public Status getStatus() { return status; }
    public void setStatus(Status status) { this.status = status; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public int getAttemptCount() { return attemptCount; }
    public boolean isConfirmedNotSent() { return confirmedNotSent; }
    public void setConfirmedNotSent(boolean value) { confirmedNotSent = value; }
    public void setAttemptCount(int attemptCount) { this.attemptCount = attemptCount; }

    public Instant getLastAttemptedAt() { return lastAttemptedAt; }
    public void setLastAttemptedAt(Instant lastAttemptedAt) { this.lastAttemptedAt = lastAttemptedAt; }

    public Instant getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(Instant deliveredAt) { this.deliveredAt = deliveredAt; }

    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }

    public int getOpenCount() { return openCount; }
    public void setOpenCount(int openCount) { this.openCount = openCount; }

    public int getClickCount() { return clickCount; }
    public void setClickCount(int clickCount) { this.clickCount = clickCount; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
