package dev.anlyzr.api.subscription;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.subscription.SubscriptionController.CheckoutReq;
import dev.anlyzr.api.subscription.SubscriptionController.CheckoutRes;
import dev.anlyzr.api.subscription.SubscriptionController.SubscriptionDto;
import dev.anlyzr.api.subscription.SubscriptionController.SubscriptionLimitDto;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.StripeProperties;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class SubscriptionService {

    @org.springframework.beans.factory.annotation.Value("${anlyzr.billing.enabled:true}")
    private boolean billingEnabled = true;

    private void requireBillingEnabled() {
        if (!billingEnabled) throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE, "Billing is disabled for this deployment.");
    }

    private static final Logger log = LoggerFactory.getLogger(SubscriptionService.class);

    private final SubscriptionRepository subscriptionRepository;
    private final StripeProperties stripeProperties;
    private final EmailProperties emailProperties;
    private final ObjectMapper objectMapper;
    private final StripeClient stripeClient;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;
    private final dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository;
    private final OperationalAuditService audit;

    @org.springframework.beans.factory.annotation.Autowired
    public SubscriptionService(
            SubscriptionRepository subscriptionRepository,
            StripeProperties stripeProperties,
            EmailProperties emailProperties,
            ObjectMapper objectMapper,
            dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository,
            OperationalAuditService audit
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.stripeProperties = stripeProperties;
        this.emailProperties = emailProperties;
        this.objectMapper = objectMapper;
        this.stripeEventRepository = stripeEventRepository;
        this.audit = audit;

        if (stripeProperties.isMock()) {
            this.stripeClient = new MockStripeClient();
        } else {
            this.stripeClient = new ProductionStripeClient(stripeProperties, objectMapper);
        }
    }

    // Constructor for testing or custom client injection
    SubscriptionService(
            SubscriptionRepository subscriptionRepository,
            StripeProperties stripeProperties,
            EmailProperties emailProperties,
            ObjectMapper objectMapper,
            StripeClient stripeClient,
            dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.stripeProperties = stripeProperties;
        this.emailProperties = emailProperties;
        this.objectMapper = objectMapper;
        this.stripeClient = stripeClient;
        this.stripeEventRepository = stripeEventRepository;
        this.audit = null;
    }

    private Subscription lockedSubscription(String userId) {
        Subscription sub = subscriptionRepository.findByUserIdForUpdate(userId)
                .orElseGet(() -> {
                    // Serialize first-use creation when there is no subscription yet.
                    subscriptionRepository.lockOwner(userId);
                    var existing = subscriptionRepository.findByUserIdForUpdate(userId);
                    if (existing.isPresent()) return existing.get();
                    Subscription newSub = new Subscription();
                    newSub.setUserId(userId);
                    newSub.setTier("free");
                    newSub.setCreditsRemaining(25);
                    newSub.setCreditsTotal(25);
                    newSub.setBillingInterval("monthly");
                    newSub.setLastCreditReset(java.time.LocalDate.now(java.time.ZoneOffset.UTC));
                    return subscriptionRepository.saveAndFlush(newSub);
                });

        if (entityManager != null) entityManager.refresh(sub);
        return sub;
    }

    @Transactional
    public SubscriptionDto getSubscriptionDto(String userId) {
        return toDto(ensureDailyReset(lockedSubscription(userId)));
    }

    public CheckoutRes createCheckoutSession(String userId, String userEmail, CheckoutReq req) {
        requireBillingEnabled();
        String tier = req.tier() != null ? req.tier().trim().toLowerCase() : "builder";
        String interval = req.interval() != null ? req.interval().trim().toLowerCase() : "monthly";

        if ("free".equalsIgnoreCase(tier)) {
            throw new IllegalArgumentException("Cannot create a checkout session for the free tier");
        }

        String priceId = stripeProperties.resolvePriceId(tier, interval);
        String successUrl = stripeProperties.getSuccessUrl(emailProperties.getAppBaseUrl());
        String cancelUrl = stripeProperties.getCancelUrl(emailProperties.getAppBaseUrl());

        String existingCustomerId = subscriptionRepository.findByUserId(userId)
                .map(Subscription::getStripeCustomerId)
                .filter(id -> id != null && !id.isBlank())
                .orElse(null);

        StripeClient.CheckoutSession session = stripeClient.createCheckoutSession(
                userId,
                userEmail,
                existingCustomerId,
                tier,
                interval,
                priceId,
                successUrl,
                cancelUrl
        );

        return new CheckoutRes(session.checkoutUrl(), session.sessionId());
    }

    public String createCustomerPortalSession(String userId) {
        requireBillingEnabled();
        Subscription sub = subscriptionRepository.findByUserId(userId)
                .orElseThrow(() -> new IllegalArgumentException("No subscription found for user"));

        String customerId = sub.getStripeCustomerId();
        if (customerId == null || customerId.isBlank()) {
            if (stripeProperties.isMock()) {
                customerId = "cus_mock_" + userId;
            } else {
                throw new IllegalArgumentException("No active Stripe billing account associated with this workspace. Please upgrade or subscribe first.");
            }
        }

        String returnUrl = emailProperties.getAppBaseUrl() + "/settings";
        return stripeClient.createCustomerPortalSession(customerId, returnUrl);
    }

    @Transactional
    public boolean processWebhook(String rawPayload, String signatureHeader) {
        requireBillingEnabled();
        if (!stripeClient.verifyWebhookSignature(rawPayload, signatureHeader)) {
            log.warn("Rejected webhook with invalid or missing Stripe signature");
            throw new IllegalArgumentException("Invalid webhook signature");
        }

        JsonNode root;
        String eventId;
        String eventType;
        JsonNode dataObject;
        try {
            root = objectMapper.readTree(rawPayload);
            eventId = root.path("id").asText();
            eventType = root.path("type").asText();
            dataObject = root.path("data").path("object");
        } catch (Exception e) {
            log.error("Failed to parse Stripe webhook JSON: {}", e.getMessage());
            throw new IllegalArgumentException("Invalid JSON payload", e);
        }

        if (eventId == null || eventId.isBlank()) {
            log.warn("Webhook event is missing event id");
            return false;
        }

        // Check persistent idempotency store
        java.util.Optional<dev.anlyzr.domain.subscription.StripeEventRecord> existingOpt = stripeEventRepository.findById(eventId);
        if (existingOpt.isPresent() && "COMPLETED".equalsIgnoreCase(existingOpt.get().getStatus())) {
            log.info("Event {} ({}) already completed. Skipping duplicate delivery.", eventId, eventType);
            return true;
        }

        dev.anlyzr.domain.subscription.StripeEventRecord record = existingOpt.orElseGet(() -> {
            dev.anlyzr.domain.subscription.StripeEventRecord r = new dev.anlyzr.domain.subscription.StripeEventRecord();
            r.setId(eventId);
            r.setEventType(eventType);
            return r;
        });
        record.setStatus("PROCESSING");
        record.setErrorMessage(null);
        try {
            stripeEventRepository.save(record);
        } catch (Exception e) {
            // If another instance inserted concurrently, check if already completed
            log.debug("Concurrent insertion detected for event {}: {}", eventId, e.getMessage());
            var recheck = stripeEventRepository.findById(eventId);
            if (recheck.isPresent() && "COMPLETED".equalsIgnoreCase(recheck.get().getStatus())) {
                return true;
            }
        }

        log.info("Processing Stripe event {} of type {}", eventId, eventType);

        try {
            switch (eventType) {
                case "checkout.session.completed" -> handleCheckoutSessionCompleted(dataObject);
                case "customer.subscription.created", "customer.subscription.updated" -> handleSubscriptionUpdated(dataObject);
                case "customer.subscription.deleted" -> handleSubscriptionDeleted(dataObject);
                default -> log.debug("Unhandled Stripe webhook event type: {}", eventType);
            }

            record.setStatus("COMPLETED");
            record.setProcessedAt(java.time.Instant.now());
            stripeEventRepository.save(record);
            return true;
        } catch (IllegalArgumentException e) {
            record.setStatus("FAILED");
            record.setErrorMessage(e.getMessage());
            stripeEventRepository.save(record);
            throw e;
        } catch (Exception e) {
            record.setStatus("FAILED");
            record.setErrorMessage(e.getMessage());
            stripeEventRepository.save(record);
            log.error("Error processing Stripe webhook: {}", e.getMessage(), e);
            throw new RuntimeException("Error processing Stripe webhook: " + e.getMessage(), e);
        }
    }

    private void handleCheckoutSessionCompleted(JsonNode sessionObj) {
        String userId = sessionObj.path("client_reference_id").asText();
        if (userId == null || userId.isBlank()) {
            userId = sessionObj.path("metadata").path("userId").asText();
        }

        if (userId == null || userId.isBlank()) {
            log.warn("checkout.session.completed missing userId reference");
            return;
        }

        String tier = sessionObj.path("metadata").path("tier").asText("builder");
        String interval = sessionObj.path("metadata").path("interval").asText("monthly");
        String customerId = sessionObj.path("customer").asText(null);
        String subscriptionId = sessionObj.path("subscription").asText(null);

        applyTierUpdate(userId, tier, interval, customerId, subscriptionId, "active");
    }

    private void handleSubscriptionUpdated(JsonNode subscriptionObj) {
        String userId = subscriptionObj.path("metadata").path("userId").asText();
        String customerId = subscriptionObj.path("customer").asText(null);
        String subId = subscriptionObj.path("id").asText(null);
        String status = subscriptionObj.path("status").asText("active");

        if (userId == null || userId.isBlank()) {
            if (customerId != null && !customerId.isBlank()) {
                userId = subscriptionRepository.findByStripeCustomerId(customerId)
                        .map(Subscription::getUserId).orElse(null);
            }
            if (userId == null && subId != null && !subId.isBlank()) {
                userId = subscriptionRepository.findByStripeSubscriptionId(subId)
                        .map(Subscription::getUserId).orElse(null);
            }
        }

        if (userId == null || userId.isBlank()) {
            log.warn("customer.subscription.updated missing userId metadata and customer/sub mapping");
            return;
        }

        if ("canceled".equalsIgnoreCase(status) || "unpaid".equalsIgnoreCase(status) || "incomplete_expired".equalsIgnoreCase(status)) {
            applyTierUpdate(userId, "free", "monthly", customerId, null, status);
            return;
        }

        String tier = subscriptionObj.path("metadata").path("tier").asText();
        if (tier == null || tier.isBlank()) {
            tier = "builder";
        }

        String interval = subscriptionObj.path("metadata").path("interval").asText("monthly");
        applyTierUpdate(userId, tier, interval, customerId, subId, status);
    }

    private void handleSubscriptionDeleted(JsonNode subscriptionObj) {
        String userId = subscriptionObj.path("metadata").path("userId").asText();
        String customerId = subscriptionObj.path("customer").asText(null);
        String subId = subscriptionObj.path("id").asText(null);

        if (userId == null || userId.isBlank()) {
            if (customerId != null && !customerId.isBlank()) {
                userId = subscriptionRepository.findByStripeCustomerId(customerId)
                        .map(Subscription::getUserId).orElse(null);
            }
            if (userId == null && subId != null && !subId.isBlank()) {
                userId = subscriptionRepository.findByStripeSubscriptionId(subId)
                        .map(Subscription::getUserId).orElse(null);
            }
        }

        if (userId == null || userId.isBlank()) {
            log.warn("customer.subscription.deleted missing userId metadata");
            return;
        }

        log.info("Subscription cancelled for user {}. Reverting to free tier.", userId);
        applyTierUpdate(userId, "free", "monthly", customerId, null, "canceled");
    }

    public Subscription ensureDailyReset(Subscription sub) {
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneOffset.UTC);
        if (sub.getLastCreditReset() == null || sub.getLastCreditReset().isBefore(today)) {
            sub.setCreditsTotal(getDailyCreditsForTier(sub.getTier()));
            sub.setCreditsRemaining(sub.getCreditsTotal());
            sub.setLastCreditReset(today);
            return subscriptionRepository.save(sub);
        }
        return sub;
    }

    public int getDailyCreditsForTier(String tier) {
        String normalizedTier = tier != null ? tier.toLowerCase().trim() : "free";
        return switch (normalizedTier) {
            case "builder" -> 100;
            case "pro" -> 500;
            case "team" -> 2500;
            default -> 25;
        };
    }

    @Transactional
    public void consumeCredits(String userId, int amount) {
        if (amount <= 0) throw new IllegalArgumentException("Credit amount must be positive");
        Subscription sub = ensureDailyReset(lockedSubscription(userId));

        if (sub.getCreditsRemaining() < amount) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.PAYMENT_REQUIRED,
                    "Daily credit limit reached. Credits replenish daily at 00:00 UTC, or upgrade your plan."
            );
        }

        sub.setCreditsRemaining(sub.getCreditsRemaining() - amount);
        subscriptionRepository.save(sub);
    }

    private void applyTierUpdate(String userId, String tier, String interval) {
        applyTierUpdate(userId, tier, interval, null, null, "active");
    }

    private void applyTierUpdate(String userId, String tier, String interval, String customerId, String subscriptionId, String stripeStatus) {
        String normalizedTier = tier != null ? tier.toLowerCase().trim() : "free";
        String normalizedInterval = interval != null ? interval.toLowerCase().trim() : "monthly";

        int credits = getDailyCreditsForTier(normalizedTier);

        Subscription sub = lockedSubscription(userId);

        sub.setTier(normalizedTier);
        sub.setBillingInterval(normalizedInterval);
        sub.setCreditsTotal(credits);
        sub.setCreditsRemaining(credits);
        sub.setLastCreditReset(java.time.LocalDate.now(java.time.ZoneOffset.UTC));
        if (customerId != null && !customerId.isBlank()) {
            sub.setStripeCustomerId(customerId);
        }
        if (subscriptionId != null) {
            sub.setStripeSubscriptionId(subscriptionId);
        } else if ("free".equalsIgnoreCase(normalizedTier)) {
            sub.setStripeSubscriptionId(null);
        }
        if (stripeStatus != null) {
            sub.setStripeStatus(stripeStatus);
        }
        subscriptionRepository.save(sub);
        if (audit != null) audit.record(userId, null, "BILLING_WEBHOOK_TIER_UPDATED", "SUBSCRIPTION", userId, "SUCCEEDED");

        log.info("Updated subscription for user {}: tier={}, interval={}, credits={}, customer={}, sub={}, status={}",
                userId, normalizedTier, normalizedInterval, credits, customerId, subscriptionId, stripeStatus);
    }

    public SubscriptionDto toDto(Subscription sub) {
        List<SubscriptionLimitDto> limits = List.of(
                new SubscriptionLimitDto("research_unlimited", "Unlimited Market Research", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("experiments_unlimited", "Unlimited Experiments", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("landing_pages_create", "Create Validation Landing Pages", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("landing_pages_publish", "Public Landing Pages", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("prospect_qualification", "Prospect Matrix", "pro".equals(sub.getTier()) || "team".equals(sub.getTier()), null),
                new SubscriptionLimitDto("outreach_campaign_approval", "Outreach Email Campaigns", "pro".equals(sub.getTier()) || "team".equals(sub.getTier()), null),
                new SubscriptionLimitDto("team_collaboration", "Multi-seat Workspaces",
                        "team".equals(sub.getTier()) && (sub.getStripeStatus() == null
                                || "active".equalsIgnoreCase(sub.getStripeStatus())
                                || "trialing".equalsIgnoreCase(sub.getStripeStatus())), null)
        );

        return new SubscriptionDto(
                sub.getTier(),
                sub.getBillingInterval() != null ? sub.getBillingInterval() : "monthly",
                sub.getCreditsRemaining(),
                sub.getCreditsTotal(),
                sub.getStripeCustomerId() != null && !sub.getStripeCustomerId().isBlank(),
                sub.getStripeStatus() != null ? sub.getStripeStatus() : "active",
                limits
        );
    }

    // Helper for testing idempotency
    public boolean isEventProcessed(String eventId) {
        return stripeEventRepository.findById(eventId)
                .map(r -> "COMPLETED".equalsIgnoreCase(r.getStatus()))
                .orElse(false);
    }
}
