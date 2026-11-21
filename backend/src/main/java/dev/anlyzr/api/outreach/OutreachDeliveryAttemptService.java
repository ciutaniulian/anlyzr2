package dev.anlyzr.api.outreach;

import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.team.TeamAccessService;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Persists an attempt before contacting a mail provider. */
@Service
public class OutreachDeliveryAttemptService {
    private final JdbcTemplate jdbc;
    private final DeliveryLogRepository deliveries;
    private final TeamAccessService access;
    private final OperationalAuditService audit;

    public OutreachDeliveryAttemptService(JdbcTemplate jdbc, DeliveryLogRepository deliveries,
                                          TeamAccessService access, OperationalAuditService audit) {
        this.jdbc = jdbc;
        this.deliveries = deliveries;
        this.access = access;
        this.audit = audit;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int claim(String projectId, String deliveryId, int hourlyLimit) {
        if (hourlyLimit <= 0) return 0;
        // Every campaign in this project takes the same lock before checking and
        // reserving capacity. Locking a delivery row alone cannot enforce a cap.
        var project = jdbc.queryForList("SELECT id FROM projects WHERE id = ? FOR UPDATE", String.class, projectId);
        if (project.isEmpty()) return 0;
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId).orElse(null);
        if (delivery == null || delivery.getStatus() != DeliveryLog.Status.queued ||
                !projectId.equals(delivery.getProjectId())) return 0;

        Long approved = jdbc.queryForObject(
                "SELECT COUNT(*) FROM outreach_messages m JOIN prospects p ON p.id = m.prospect_id " +
                "WHERE m.id = ? AND m.project_id = ? AND m.campaign_id = ? AND m.review_state = 'approved' " +
                "AND m.subject = ? AND m.body = ? AND p.project_id = ? AND p.verification_state = 'verified' " +
                "AND p.recipient_email = ? AND p.state NOT IN ('not_interested', 'bounced', 'unsubscribed')",
                Long.class,
                delivery.getOutreachMessageId(), projectId, delivery.getCampaignId(),
                delivery.getApprovedSubject(), delivery.getApprovedBody(), projectId, delivery.getToEmail());
        String normalizedEmail = dev.anlyzr.domain.outreach.EmailSuppression.normalizeEmail(delivery.getToEmail());
        Long suppressed = normalizedEmail == null ? 0L : jdbc.queryForObject(
                "SELECT COUNT(*) FROM email_suppressions WHERE email = ?",
                Long.class, normalizedEmail);
        if (suppressed != null && suppressed > 0) {
            delivery.setStatus(DeliveryLog.Status.failed);
            delivery.setErrorMessage("Recipient email is suppressed (unsubscribed, bounced, or complained); delivery aborted.");
            deliveries.saveAndFlush(delivery);
            return -1;
        }
        if (delivery.getApprovedSubject() == null || delivery.getApprovedBody() == null || approved == null || approved != 1) {
            delivery.setStatus(DeliveryLog.Status.failed);
            delivery.setErrorMessage("Approved content or verified recipient no longer matches this queued email; review and create a new message before sending.");
            deliveries.saveAndFlush(delivery);
            return -1;
        }

        Instant now = Instant.now();
        Long used = jdbc.queryForObject(
                "SELECT COUNT(*) FROM outreach_send_attempts WHERE project_id = ? AND reserved_at >= ?",
                Long.class, projectId, OffsetDateTime.ofInstant(now.minus(1, ChronoUnit.HOURS), ZoneOffset.UTC));
        if (used != null && used >= hourlyLimit) return 0;

        delivery.setStatus(DeliveryLog.Status.sending);
        delivery.setConfirmedNotSent(false);
        delivery.setAttemptCount(delivery.getAttemptCount() + 1);
        delivery.setLastAttemptedAt(now);
        deliveries.saveAndFlush(delivery);
        jdbc.update("INSERT INTO outreach_send_attempts (id, delivery_id, project_id, reserved_at) VALUES (?, ?, ?, ?)",
                UUID.randomUUID().toString(), deliveryId, projectId, OffsetDateTime.ofInstant(now, ZoneOffset.UTC));
        return delivery.getAttemptCount();
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void failSuppressed(String deliveryId) {
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId).orElse(null);
        if (delivery == null || delivery.getStatus() != DeliveryLog.Status.queued) return;
        delivery.setStatus(DeliveryLog.Status.failed);
        delivery.setErrorMessage("Recipient email is suppressed (unsubscribed, bounced, or complained); delivery aborted.");
        deliveries.saveAndFlush(delivery);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void sent(String deliveryId, int attemptCount) {
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId).orElseThrow();
        if (delivery.getStatus() != DeliveryLog.Status.sending || delivery.getAttemptCount() != attemptCount) return;
        delivery.setStatus(DeliveryLog.Status.sent);
        delivery.setDeliveredAt(Instant.now());
        delivery.setErrorMessage(null);
        deliveries.saveAndFlush(delivery);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void uncertain(String deliveryId, int attemptCount, String reason) {
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId).orElseThrow();
        if (delivery.getStatus() != DeliveryLog.Status.sending || delivery.getAttemptCount() != attemptCount) return;
        delivery.setStatus(DeliveryLog.Status.uncertain);
        delivery.setErrorMessage(reason);
        deliveries.saveAndFlush(delivery);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public String markAbandoned(String deliveryId, Instant before) {
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId).orElse(null);
        if (delivery == null || delivery.getStatus() != DeliveryLog.Status.sending ||
                delivery.getLastAttemptedAt() == null || !delivery.getLastAttemptedAt().isBefore(before)) return null;
        delivery.setStatus(DeliveryLog.Status.uncertain);
        delivery.setErrorMessage("Send worker stopped before delivery could be confirmed; confirm the final outcome with your email provider");
        deliveries.saveAndFlush(delivery);
        return delivery.getCampaignId();
    }

    public enum ReconciliationOutcome { provider_confirmed_sent, provider_confirmed_not_sent }

    @Transactional
    public void reconcile(String actorId, String projectId, String campaignId, String deliveryId,
                          ReconciliationOutcome outcome, int attemptCount) {
        access.requireProject(actorId, projectId, dev.anlyzr.api.team.TeamPermission.OUTREACH_SEND);
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId)
                .filter(d -> projectId.equals(d.getProjectId()) && campaignId.equals(d.getCampaignId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery not found"));
        if (delivery.getStatus() != DeliveryLog.Status.uncertain || delivery.getAttemptCount() != attemptCount)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Delivery changed; refresh its status before reviewing again");
        boolean sent = outcome == ReconciliationOutcome.provider_confirmed_sent;
        delivery.setConfirmedNotSent(!sent);
        delivery.setStatus(sent ? DeliveryLog.Status.sent : DeliveryLog.Status.failed);
        if (sent) delivery.setDeliveredAt(delivery.getLastAttemptedAt());
        delivery.setErrorMessage(sent ? null : "Provider confirmed this email was not sent. Delivery closed without retrying.");
        deliveries.saveAndFlush(delivery);
        audit.record(actorId, projectId, sent ? "OUTREACH_DELIVERY_CONFIRMED_SENT" : "OUTREACH_DELIVERY_CONFIRMED_NOT_SENT",
                "OUTREACH_DELIVERY", deliveryId, "SUCCEEDED");
    }

    @Transactional
    public void retry(String actorId, String projectId, String campaignId, String deliveryId,
                      int attemptCount, int maxAttempts) {
        access.requireProject(actorId, projectId, dev.anlyzr.api.team.TeamPermission.OUTREACH_SEND);
        jdbc.queryForList("SELECT id FROM projects WHERE id = ? FOR UPDATE", String.class, projectId);
        DeliveryLog delivery = deliveries.findByIdForUpdate(deliveryId)
                .filter(d -> projectId.equals(d.getProjectId()) && campaignId.equals(d.getCampaignId()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Delivery not found"));
        if (delivery.getStatus() != DeliveryLog.Status.failed || !delivery.isConfirmedNotSent() ||
                delivery.getAttemptCount() != attemptCount || attemptCount >= maxAttempts)
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Only the current provider-confirmed unsent delivery below the attempt limit can be retried");
        String normalizedEmail = dev.anlyzr.domain.outreach.EmailSuppression.normalizeEmail(delivery.getToEmail());
        Long suppressed = normalizedEmail == null ? 0L : jdbc.queryForObject(
                "SELECT COUNT(*) FROM email_suppressions WHERE email = ?",
                Long.class, normalizedEmail);
        if (suppressed != null && suppressed > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Recipient email is suppressed and cannot be retried");
        }
        // Claim revalidates the approved snapshot and recipient before reserving any send.
        delivery.setStatus(DeliveryLog.Status.queued);
        delivery.setConfirmedNotSent(false);
        delivery.setErrorMessage(null);
        deliveries.saveAndFlush(delivery);
        audit.record(actorId, projectId, "OUTREACH_DELIVERY_RETRY_QUEUED", "OUTREACH_DELIVERY", deliveryId, "SUCCEEDED");
    }
}
