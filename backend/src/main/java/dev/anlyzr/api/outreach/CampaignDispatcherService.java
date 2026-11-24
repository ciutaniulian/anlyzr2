package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLog.Status;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.domain.outreach.EmailSuppression;
import dev.anlyzr.domain.outreach.EmailSuppressionRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.HashSet;
import java.util.Set;

/**
 * Production campaign dispatcher: enqueues and asynchronously delivers outreach emails
 * with rate limiting, retry mechanics, and idempotency guarantees.
 *
 * <p>Dispatch flow:
 * <ol>
 *   <li>Controller calls {@link #dispatch} — creates DeliveryLog records (queued) and returns immediately.</li>
 *   <li>{@link #sendBatch} runs asynchronously on the outreachDispatchExecutor thread pool.</li>
 *   <li>Queued work is recovered by {@link #retryFailed}; uncertain provider outcomes require review before an explicit retry.</li>
 * </ol>
 */
@Service
public class CampaignDispatcherService {
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private dev.anlyzr.api.team.TeamAccessService teamAccess;

    private static final Logger log = LoggerFactory.getLogger(CampaignDispatcherService.class);

    private final EmailService emailService;
    private final EmailProperties emailProperties;
    private final CampaignRepository campaignRepository;
    private final OutreachMessageRepository outreachMessageRepository;
    private final DeliveryLogRepository deliveryLogRepository;
    private final ProspectRepository prospectRepository;
    private final ApplicationEventPublisher events;
    private final OutreachDeliveryAttemptService attempts;
    private final OperationalAuditService audit;
    private String retryCursor;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OutreachQueueIntegrityService queueIntegrity;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private OutreachTrackingService tracking;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private EmailSuppressionRepository emailSuppressionRepository;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private TransactionTemplate transactions;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;
    @org.springframework.beans.factory.annotation.Value("${anlyzr.outreach.enabled:${OUTREACH_ENABLED:true}}")
    private boolean outreachEnabled = true;

    public void setEmailSuppressionRepository(EmailSuppressionRepository emailSuppressionRepository) {
        this.emailSuppressionRepository = emailSuppressionRepository;
    }

    @org.springframework.beans.factory.annotation.Autowired
    public CampaignDispatcherService(
            EmailService emailService,
            EmailProperties emailProperties,
            CampaignRepository campaignRepository,
            OutreachMessageRepository outreachMessageRepository,
            DeliveryLogRepository deliveryLogRepository,
            ProspectRepository prospectRepository,
            ApplicationEventPublisher events,
            OutreachDeliveryAttemptService attempts,
            OperationalAuditService audit) {
        this.emailService = emailService;
        this.emailProperties = emailProperties;
        this.campaignRepository = campaignRepository;
        this.outreachMessageRepository = outreachMessageRepository;
        this.deliveryLogRepository = deliveryLogRepository;
        this.prospectRepository = prospectRepository;
        this.events = events;
        this.attempts = attempts;
        this.audit = audit;
    }

    public CampaignDispatcherService(EmailService emailService, EmailProperties emailProperties,
            CampaignRepository campaignRepository, OutreachMessageRepository outreachMessageRepository,
            DeliveryLogRepository deliveryLogRepository, ProspectRepository prospectRepository,
            ApplicationEventPublisher events, OutreachDeliveryAttemptService attempts) {
        this(emailService, emailProperties, campaignRepository, outreachMessageRepository,
                deliveryLogRepository, prospectRepository, events, attempts, null);
    }

    // -------------------------------------------------------------------------
    // Public API
    // -------------------------------------------------------------------------

    /**
     * Enqueues all approved outreach messages for a campaign and triggers async delivery.
     * Returns immediately with a count of queued recipients.
     *
     * @throws ResponseStatusException 404 if campaign not found or not owned by user's project
     * @throws ResponseStatusException 400 if campaign is not in an approved/ready state
     */
    @Transactional
    public DispatchStartedDto dispatch(String projectId, String campaignId) {
        return dispatch(null, projectId, campaignId);
    }

    @Transactional
    public DispatchStartedDto dispatch(String actorId, String projectId, String campaignId) {
        if (!outreachEnabled) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Automated outreach campaigns are disabled in this environment.");
        }
        if (teamAccess != null && actorId != null) teamAccess.requireProject(actorId, projectId, dev.anlyzr.api.team.TeamPermission.OUTREACH_SEND);
        if (queueIntegrity != null) queueIntegrity.lockProject(projectId);
        Campaign campaign = campaignRepository.findById(campaignId)
                .filter(c -> c.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));

        if (!"approved".equals(campaign.getStatus()) && !"ready".equals(campaign.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Campaign must be in 'approved' or 'ready' state to dispatch. Current: " + campaign.getStatus());
        }

        // Load all approved outreach messages for this campaign
        List<OutreachMessage> messages = outreachMessageRepository
                .findByProjectIdAndCampaignId(projectId, campaignId)
                .stream()
                .filter(m -> "approved".equals(m.getReviewState()) || "ready".equals(m.getReviewState()))
                .toList();

        if (messages.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "No approved outreach messages found for campaign. Approve at least one message before dispatching.");
        }

        int queued = 0;
        for (OutreachMessage msg : messages) {
            String idempotencyKey = buildIdempotencyKey(campaignId, msg.getProspectId(), msg.getId());

            // Skip if already dispatched (idempotency)
            if (deliveryLogRepository.findByIdempotencyKey(idempotencyKey).isPresent()) {
                log.debug("[Dispatcher] Skipping duplicate dispatch: idempotencyKey={}", idempotencyKey);
                continue;
            }

            Optional<Prospect> prospectOpt = prospectRepository.findById(msg.getProspectId());
            Prospect prospect = prospectOpt
                    .filter(p -> projectId.equals(p.getProjectId()))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Approved message has no prospect in this project"));
            String toEmail = prospect.getRecipientEmail();
            if (!"verified".equals(prospect.getVerificationState()) ||
                    toEmail == null || !toEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Every outreach recipient needs an explicit verified email address");
            }
            if (isSuppressedOrOptedOut(prospect, toEmail)) {
                log.info("[Dispatcher] Skipping suppressed or opted-out prospect {} ({}) in campaign {}",
                        prospect.getId(), toEmail, campaignId);
                continue;
            }

            DeliveryLog log = new DeliveryLog();
            log.setOutreachMessageId(msg.getId());
            log.setCampaignId(campaignId);
            log.setProjectId(projectId);
            log.setToEmail(toEmail);
            if (msg.getSubject() == null || msg.getSubject().isBlank() || msg.getBody() == null || msg.getBody().isBlank())
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Approved outreach requires a subject and body");
            log.setApprovedSubject(msg.getSubject());
            log.setApprovedBody(msg.getBody());
            log.setStatus(Status.queued);
            log.setIdempotencyKey(idempotencyKey);
            log.setProvider(emailProperties.getProvider());
            deliveryLogRepository.save(log);
            queued++;
        }

        log.info("[Dispatcher] Campaign {} enqueued {} messages for project {}", campaignId, queued, projectId);

        // Mark campaign as dispatching
        campaign.setStatus("dispatching");
        campaignRepository.save(campaign);

        if (audit != null) audit.record(actorId, projectId, "CAMPAIGN_DISPATCH_QUEUED",
                "CAMPAIGN", campaignId, "SUCCEEDED");
        if (queued > 0 && metrics != null) metrics.recordCampaignDispatched();

        // The listener starts delivery only after this transaction commits.
        if (queued > 0) events.publishEvent(new DispatchRequested(projectId, campaignId));
        else updateCampaignStatus(campaignId);

        return new DispatchStartedDto(campaignId, queued, campaign.getStatus());
    }

    /**
     * Returns delivery status for logs in a campaign, bounded by a page limit.
     */
    @Transactional(readOnly = true)
    public List<DeliveryLog> getDeliveryStatus(String projectId, String campaignId) {
        return getDeliveryStatus(projectId, campaignId, 500);
    }

    @Transactional(readOnly = true)
    public List<DeliveryLog> getDeliveryStatus(String projectId, String campaignId, int limit) {
        // Verify campaign ownership
        campaignRepository.findById(campaignId)
                .filter(c -> c.getProjectId().equals(projectId))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));
        int boundedLimit = Math.max(1, Math.min(limit, 1000));
        List<DeliveryLog> paged = deliveryLogRepository.findPageByCampaignIdOrderByCreatedAtDesc(
                campaignId, PageRequest.of(0, boundedLimit));
        if (paged != null && !paged.isEmpty()) {
            return paged;
        }
        List<DeliveryLog> all = deliveryLogRepository.findByCampaignIdOrderByCreatedAtDesc(campaignId);
        return all == null ? List.of() : all.stream().limit(boundedLimit).toList();
    }

    // -------------------------------------------------------------------------
    // Async Dispatch
    // -------------------------------------------------------------------------

    /**
     * Asynchronously delivers queued DeliveryLog records for a campaign in a bounded batch,
     * respecting the per-project rate limit.
     */
    public void sendBatch(String projectId, String campaignId) {
        List<String> queued = deliveryLogRepository.findQueuedIdsByCampaignId(campaignId);
        if (queued == null) {
            queued = List.of();
        }

        log.info("[Dispatcher:Async] Starting batch for campaign {} — {} messages", campaignId, queued.size());

        for (String deliveryId : queued) {
            DeliveryLog dl = deliveryLogRepository.findById(deliveryId).orElse(null);
            if (dl == null || dl.getStatus() != Status.queued) continue;

            if (isEmailSuppressed(dl.getToEmail())) {
                log.info("[Dispatcher:Async] Skipping suppressed recipient {} for delivery {}", dl.getToEmail(), deliveryId);
                attempts.failSuppressed(deliveryId);
                continue;
            }

            int attemptCount = attempts.claim(projectId, deliveryId, emailProperties.getOutreachRateLimitPerHour());
            if (attemptCount < 0) continue;
            if (attemptCount == 0) {
                log.info("[Dispatcher:RateLimit] Leaving remaining messages queued for campaign {}", campaignId);
                break;
            }

            try {
                String htmlBody = tracking == null ? buildHtmlBody(dl.getApprovedBody()) : tracking.render(dl);
                emailService.sendOutreachEmail(
                        dl.getToEmail(),
                        emailProperties.getFromName(),
                        dl.getApprovedSubject(),
                        htmlBody,
                        dl.getIdempotencyKey(),
                        emailProperties.getOutreachReplyDomain() == null || emailProperties.getOutreachReplyDomain().isBlank()
                                ? null : "reply+" + campaignId + "@" + emailProperties.getOutreachReplyDomain().trim()
                );
                attempts.sent(deliveryId, attemptCount);
                log.info("[Dispatcher:Async] Sent to {} (campaign {})", dl.getToEmail(), campaignId);
            } catch (Exception e) {
                log.error("[Dispatcher:Async] Failed delivery to {}: {}", dl.getToEmail(), e.getMessage());
                if (metrics != null) metrics.recordOutreachDeliveryFailure();
                // A timeout, SMTP error, or failed acknowledgement may follow provider
                // acceptance. Never resend automatically without a reliable receipt.
                attempts.uncertain(deliveryId, attemptCount, truncate(e.getMessage(), 1000));
            }
        }

        updateCampaignStatus(campaignId);
    }

    /**
     * Scheduled recovery: reschedule queued work in bounded pages and expose
     * abandoned in-flight sends for manual reconciliation. Ambiguous sends are
     * never retried automatically.
     */
    @Scheduled(fixedDelay = 15 * 60 * 1000)
    public void retryFailed() {
        Instant staleBefore = Instant.now().minusSeconds(300);
        for (String id : deliveryLogRepository.findStaleSendingIds(staleBefore, PageRequest.of(0, 500))) {
            String campaignId = attempts.markAbandoned(id, staleBefore);
            if (campaignId != null) updateCampaignStatus(campaignId);
        }
        int maxRetries = emailProperties.getOutreachMaxRetries();
        List<DeliveryLog> due = deliveryLogRepository.findQueuedForRetry(maxRetries, retryCursor, PageRequest.of(0, 500));
        if (due.isEmpty()) {
            retryCursor = null;
            return;
        }
        retryCursor = due.size() < 500 ? null : due.get(due.size() - 1).getId();
        Set<DispatchRequested> campaigns = new HashSet<>();
        for (DeliveryLog delivery : due) {
            if (isEmailSuppressed(delivery.getToEmail())) {
                attempts.failSuppressed(delivery.getId());
                updateCampaignStatus(delivery.getCampaignId());
                continue;
            }
            campaigns.add(new DispatchRequested(delivery.getProjectId(), delivery.getCampaignId()));
        }
        campaigns.forEach(events::publishEvent);
    }

    @Transactional
    public void reconcileDelivery(String actorId, String projectId, String campaignId, String deliveryId,
                                  OutreachDeliveryAttemptService.ReconciliationOutcome outcome, int attemptCount) {
        attempts.reconcile(actorId, projectId, campaignId, deliveryId, outcome, attemptCount);
        updateCampaignStatus(campaignId);
    }

    @Transactional
    public void retryDelivery(String actorId, String projectId, String campaignId, String deliveryId, int attemptCount) {
        attempts.retry(actorId, projectId, campaignId, deliveryId, attemptCount, emailProperties.getOutreachMaxRetries());
        updateCampaignStatus(campaignId);
        events.publishEvent(new DispatchRequested(projectId, campaignId));
    }

    // -------------------------------------------------------------------------
    // Private Helpers
    // -------------------------------------------------------------------------

    private String buildIdempotencyKey(String campaignId, String prospectId, String messageId) {
        try {
            String raw = campaignId + "|" + prospectId + "|" + messageId;
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            // Fallback to concatenation (should never happen — SHA-256 is always available)
            return (campaignId + prospectId + messageId).substring(0, Math.min(128, (campaignId + prospectId + messageId).length()));
        }
    }

    /**
     * Wraps plain text body in a simple HTML envelope.
     */
    private String buildHtmlBody(String plainBody) {
        String escaped = plainBody
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\n", "<br/>");
        return "<html><body style=\"font-family:sans-serif;line-height:1.6;color:#1a1a1a;\">"
                + "<p>" + escaped + "</p>"
                + "</body></html>";
    }

    /**
     * After batch completes, update the campaign status based on delivery outcomes.
     */
    @Transactional
    public void updateCampaignStatus(String campaignId) {
        if (transactions != null) {
            transactions.executeWithoutResult(status -> doUpdateCampaignStatus(campaignId));
        } else {
            doUpdateCampaignStatus(campaignId);
        }
    }

    private void doUpdateCampaignStatus(String campaignId) {
        Campaign campaign = campaignRepository.findByIdForUpdate(campaignId)
                .or(() -> campaignRepository.findById(campaignId))
                .orElse(null);
        if (campaign == null) return;

        long failed = deliveryLogRepository.countByCampaignIdAndStatus(campaignId, Status.failed);
        long bounced = deliveryLogRepository.countByCampaignIdAndStatus(campaignId, Status.bounced);
        long uncertain = deliveryLogRepository.countByCampaignIdAndStatus(campaignId, Status.uncertain);
        long sending = deliveryLogRepository.countByCampaignIdAndStatus(campaignId, Status.sending);
        long queued = deliveryLogRepository.countByCampaignIdAndStatus(campaignId, Status.queued);

        if (uncertain > 0) {
            campaign.setStatus("needs_review");
        } else if (queued > 0 || sending > 0) {
            campaign.setStatus("dispatching");
        } else if (failed > 0 || bounced > 0) {
            campaign.setStatus("failed");
        } else {
            campaign.setStatus("complete");
        }
        campaignRepository.save(campaign);
        log.info("[Dispatcher] Campaign {} status → {} (failed={}, bounced={}, uncertain={}, sending={}, queued={})",
                 campaignId, campaign.getStatus(), failed, bounced, uncertain, sending, queued);
    }

    private boolean isSuppressedOrOptedOut(Prospect prospect, String toEmail) {
        if (prospect != null && prospect.getState() != null) {
            String state = prospect.getState().trim().toLowerCase(Locale.ROOT);
            if ("not_interested".equals(state) || "bounced".equals(state) || "unsubscribed".equals(state)) {
                return true;
            }
        }
        return isEmailSuppressed(toEmail);
    }

    private boolean isEmailSuppressed(String rawEmail) {
        if (emailSuppressionRepository == null || rawEmail == null) return false;
        String normalized = EmailSuppression.normalizeEmail(rawEmail);
        return normalized != null && emailSuppressionRepository.existsByEmail(normalized);
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return null;
        return s.length() <= maxLen ? s : s.substring(0, maxLen);
    }

    // -------------------------------------------------------------------------
    // DTO
    // -------------------------------------------------------------------------

    public record DispatchStartedDto(String campaignId, int queuedCount, String status) {}
    public record DispatchRequested(String projectId, String campaignId) {}
}
