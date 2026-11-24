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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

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
    private final TransactionTemplate transactionTemplate;
    private final TransactionTemplate requiresNewTransaction;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;

    @org.springframework.beans.factory.annotation.Autowired
    public SubscriptionService(
            SubscriptionRepository subscriptionRepository,
            StripeProperties stripeProperties,
            EmailProperties emailProperties,
            ObjectMapper objectMapper,
            dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository,
            OperationalAuditService audit,
            @org.springframework.beans.factory.annotation.Autowired(required = false) PlatformTransactionManager transactionManager
    ) {
        this.subscriptionRepository = subscriptionRepository;
        this.stripeProperties = stripeProperties;
        this.emailProperties = emailProperties;
        this.objectMapper = objectMapper;
        this.stripeEventRepository = stripeEventRepository;
        this.audit = audit;
        if (transactionManager != null) {
            this.transactionTemplate = new TransactionTemplate(transactionManager);
            this.requiresNewTransaction = new TransactionTemplate(transactionManager);
            this.requiresNewTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        } else {
            this.transactionTemplate = null;
            this.requiresNewTransaction = null;
        }

        if (stripeProperties.isMock()) {
            this.stripeClient = new MockStripeClient();
        } else {
            this.stripeClient = new ProductionStripeClient(stripeProperties, objectMapper);
        }
    }

    public SubscriptionService(
            SubscriptionRepository subscriptionRepository,
            StripeProperties stripeProperties,
            EmailProperties emailProperties,
            ObjectMapper objectMapper,
            dev.anlyzr.domain.subscription.StripeEventRepository stripeEventRepository,
            OperationalAuditService audit
    ) {
        this(subscriptionRepository, stripeProperties, emailProperties, objectMapper, stripeEventRepository, audit, null);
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
        this.transactionTemplate = null;
        this.requiresNewTransaction = null;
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

    public static boolean isEntitlementActive(Subscription sub) {
        if (sub == null) {
            return false;
        }
        String status = sub.getStripeStatus();
        return status == null
                || "active".equalsIgnoreCase(status)
                || "trialing".equalsIgnoreCase(status);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public boolean processWebhook(String rawPayload, String signatureHeader) {
        requireBillingEnabled();
        if (!stripeClient.verifyWebhookSignature(rawPayload, signatureHeader)) {
            log.warn("Rejected webhook with invalid or missing Stripe signature");
            if (metrics != null) metrics.recordStripeWebhookFailure();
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
            if (metrics != null) metrics.recordStripeWebhookFailure();
            throw new IllegalArgumentException("Invalid JSON payload", e);
        }

        if (eventId == null || eventId.isBlank()) {
            log.warn("Webhook event is missing event id");
            return false;
        }

        if (!claimWebhookProcessing(eventId, eventType)) {
            log.info("Event {} ({}) already processing or completed. Skipping duplicate delivery.", eventId, eventType);
            return true;
        }

        log.info("Processing Stripe event {} of type {}", eventId, eventType);

        try {
            executeInTransaction(() -> {
                switch (eventType) {
                    case "checkout.session.completed" -> handleCheckoutSessionCompleted(dataObject);
                    case "customer.subscription.created", "customer.subscription.updated" -> handleSubscriptionUpdated(dataObject);
                    case "customer.subscription.deleted" -> handleSubscriptionDeleted(dataObject);
                    case "invoice.paid" -> handleInvoicePaid(dataObject);
                    case "invoice.payment_failed" -> handleInvoicePaymentFailed(dataObject);
                    default -> log.debug("Unhandled Stripe webhook event type: {}", eventType);
                }
            });

            persistWebhookCompleted(eventId, eventType);
            return true;
        } catch (IllegalArgumentException e) {
            persistWebhookFailure(eventId, eventType, e.getMessage() != null ? e.getMessage() : e.toString());
            throw e;
        } catch (Exception e) {
            persistWebhookFailure(eventId, eventType, e.getMessage() != null ? e.getMessage() : e.toString());
            log.error("Error processing Stripe webhook: {}", e.getMessage(), e);
            throw new RuntimeException("Error processing Stripe webhook: " + e.getMessage(), e);
        }
    }

    private void executeInTransaction(Runnable action) {
        if (transactionTemplate != null) {
            transactionTemplate.executeWithoutResult(status -> action.run());
        } else {
            action.run();
        }
    }

    private boolean claimWebhookProcessing(String eventId, String eventType) {
        if (eventId == null || eventId.isBlank()) return false;
        java.util.function.Supplier<Boolean> claim = () -> {
            java.util.Optional<dev.anlyzr.domain.subscription.StripeEventRecord> existingOpt = stripeEventRepository.findById(eventId);
            if (existingOpt.isPresent()) {
                String currentStatus = existingOpt.get().getStatus();
                if ("COMPLETED".equalsIgnoreCase(currentStatus) || "PROCESSING".equalsIgnoreCase(currentStatus)) {
                    return false;
                }
                if (requiresNewTransaction != null) {
                    return stripeEventRepository.claimFailedEvent(eventId, eventType) == 1;
                }
                dev.anlyzr.domain.subscription.StripeEventRecord existing = existingOpt.get();
                existing.setStatus("PROCESSING");
                existing.setEventType(eventType);
                existing.setErrorMessage(null);
                stripeEventRepository.saveAndFlush(existing);
                return true;
            }
            dev.anlyzr.domain.subscription.StripeEventRecord newRec = new dev.anlyzr.domain.subscription.StripeEventRecord();
            newRec.setId(eventId);
            newRec.setEventType(eventType);
            newRec.setStatus("PROCESSING");
            newRec.setErrorMessage(null);
            stripeEventRepository.saveAndFlush(newRec);
            return true;
        };
        try {
            if (requiresNewTransaction != null) {
                Boolean claimed = requiresNewTransaction.execute(status -> claim.get());
                return Boolean.TRUE.equals(claimed);
            }
            return claim.get();
        } catch (Exception e) {
            log.debug("Concurrent claim rejected for event {}: {}", eventId, e.getMessage());
            return false;
        }
    }

    private void persistWebhookCompleted(String eventId, String eventType) {
        if (eventId == null || eventId.isBlank()) return;
        Runnable write = () -> {
            dev.anlyzr.domain.subscription.StripeEventRecord r = stripeEventRepository.findById(eventId).orElseGet(() -> {
                dev.anlyzr.domain.subscription.StripeEventRecord newRec = new dev.anlyzr.domain.subscription.StripeEventRecord();
                newRec.setId(eventId);
                newRec.setEventType(eventType);
                return newRec;
            });
            r.setStatus("COMPLETED");
            r.setErrorMessage(null);
            r.setProcessedAt(java.time.Instant.now());
            stripeEventRepository.saveAndFlush(r);
        };
        if (requiresNewTransaction != null) {
            requiresNewTransaction.executeWithoutResult(status -> write.run());
        } else {
            write.run();
        }
    }

    private void persistWebhookFailure(String eventId, String eventType, String errorMessage) {
        if (metrics != null) metrics.recordStripeWebhookFailure();
        if (eventId == null || eventId.isBlank()) return;
        String finalError = (errorMessage != null && !errorMessage.isBlank())
                ? errorMessage
                : "Unknown error during webhook processing";
        Runnable write = () -> {
            dev.anlyzr.domain.subscription.StripeEventRecord r = stripeEventRepository.findById(eventId).orElseGet(() -> {
                dev.anlyzr.domain.subscription.StripeEventRecord newRec = new dev.anlyzr.domain.subscription.StripeEventRecord();
                newRec.setId(eventId);
                newRec.setEventType(eventType);
                return newRec;
            });
            r.setStatus("FAILED");
            r.setErrorMessage(finalError);
            r.setProcessedAt(java.time.Instant.now());
            stripeEventRepository.saveAndFlush(r);
        };
        if (requiresNewTransaction != null) {
            requiresNewTransaction.executeWithoutResult(status -> write.run());
        } else {
            write.run();
        }
    }

    @Transactional
    public void handleCheckoutSessionCompleted(JsonNode sessionObj) {
        String userId = sessionObj.path("client_reference_id").asText();
        if (userId == null || userId.isBlank()) {
            userId = sessionObj.path("metadata").path("userId").asText();
        }

        if (userId == null || userId.isBlank()) {
            log.warn("checkout.session.completed missing userId reference");
            return;
        }

        JsonNode paymentStatusNode = sessionObj.get("payment_status");
        if (paymentStatusNode != null && !paymentStatusNode.isNull()) {
            String paymentStatus = paymentStatusNode.asText("").trim();
            if (!paymentStatus.isEmpty()
                    && !"paid".equalsIgnoreCase(paymentStatus)
                    && !"no_payment_required".equalsIgnoreCase(paymentStatus)) {
                log.info("Skipping entitlement activation for checkout.session.completed user {} with payment_status={}",
                        userId, paymentStatus);
                return;
            }
        }

        String tier = sessionObj.path("metadata").path("tier").asText("builder");
        String interval = sessionObj.path("metadata").path("interval").asText("monthly");
        String customerId = sessionObj.path("customer").asText(null);
        String subscriptionId = sessionObj.path("subscription").asText(null);

        applyTierUpdate(userId, tier, interval, customerId, subscriptionId, "active");
    }

    @Transactional
    public void handleSubscriptionUpdated(JsonNode subscriptionObj) {
        String userId = subscriptionObj.path("metadata").path("userId").asText();
        String customerId = subscriptionObj.path("customer").asText(null);
        String subId = subscriptionObj.path("id").asText(null);
        String status = subscriptionObj.path("status").asText("active");

        Subscription existingSub = null;
        if (customerId != null && !customerId.isBlank()) {
            existingSub = subscriptionRepository.findByStripeCustomerId(customerId).orElse(null);
        }
        if (existingSub == null && subId != null && !subId.isBlank()) {
            existingSub = subscriptionRepository.findByStripeSubscriptionId(subId).orElse(null);
        }

        if (userId == null || userId.isBlank()) {
            if (existingSub != null) {
                userId = existingSub.getUserId();
            }
        } else if (existingSub == null) {
            existingSub = subscriptionRepository.findByUserId(userId).orElse(null);
        }

        if (userId == null || userId.isBlank()) {
            log.warn("customer.subscription.updated missing userId metadata and customer/sub mapping");
            return;
        }

        if ("canceled".equalsIgnoreCase(status) || "unpaid".equalsIgnoreCase(status) || "incomplete_expired".equalsIgnoreCase(status)) {
            applyTierUpdate(userId, "free", "monthly", customerId, null, status);
            return;
        }

        String priceId = extractSubscriptionPriceId(subscriptionObj);
        var resolvedPrice = stripeProperties.resolveTierAndIntervalByPriceId(priceId);

        String tier;
        String interval;
        if (resolvedPrice.isPresent()) {
            tier = resolvedPrice.get().tier();
            interval = resolvedPrice.get().interval();
        } else {
            String metaTier = subscriptionObj.path("metadata").path("tier").asText(null);
            if (metaTier != null && !metaTier.isBlank()) {
                tier = metaTier.trim().toLowerCase();
            } else if (existingSub != null && existingSub.getTier() != null
                    && !existingSub.getTier().isBlank()
                    && !"free".equalsIgnoreCase(existingSub.getTier())) {
                tier = existingSub.getTier().trim().toLowerCase();
            } else {
                tier = "builder";
            }

            String metaInterval = subscriptionObj.path("metadata").path("interval").asText(null);
            String itemInterval = extractSubscriptionRecurringInterval(subscriptionObj);
            if (metaInterval != null && !metaInterval.isBlank()) {
                interval = normalizeBillingInterval(metaInterval);
            } else if (itemInterval != null && !itemInterval.isBlank()) {
                interval = normalizeBillingInterval(itemInterval);
            } else if (existingSub != null && existingSub.getBillingInterval() != null && !existingSub.getBillingInterval().isBlank()) {
                interval = normalizeBillingInterval(existingSub.getBillingInterval());
            } else {
                interval = "monthly";
            }
        }

        applyTierUpdate(userId, tier, interval, customerId, subId, status);
    }

    private String extractSubscriptionPriceId(JsonNode subscriptionObj) {
        if (subscriptionObj == null) return null;
        JsonNode itemsData = subscriptionObj.path("items").path("data");
        if (itemsData.isArray() && !itemsData.isEmpty()) {
            JsonNode firstItem = itemsData.get(0);
            String priceId = firstItem.path("price").path("id").asText(null);
            if (priceId != null && !priceId.isBlank()) {
                return priceId.trim();
            }
            String planId = firstItem.path("plan").path("id").asText(null);
            if (planId != null && !planId.isBlank()) {
                return planId.trim();
            }
        }
        String topPriceId = subscriptionObj.path("price").path("id").asText(null);
        if (topPriceId != null && !topPriceId.isBlank()) {
            return topPriceId.trim();
        }
        String topPlanId = subscriptionObj.path("plan").path("id").asText(null);
        if (topPlanId != null && !topPlanId.isBlank()) {
            return topPlanId.trim();
        }
        return null;
    }

    private String extractSubscriptionRecurringInterval(JsonNode subscriptionObj) {
        if (subscriptionObj == null) return null;
        JsonNode itemsData = subscriptionObj.path("items").path("data");
        if (itemsData.isArray() && !itemsData.isEmpty()) {
            JsonNode firstItem = itemsData.get(0);
            String recurringInterval = firstItem.path("price").path("recurring").path("interval").asText(null);
            if (recurringInterval != null && !recurringInterval.isBlank()) {
                return recurringInterval.trim();
            }
            String planInterval = firstItem.path("plan").path("interval").asText(null);
            if (planInterval != null && !planInterval.isBlank()) {
                return planInterval.trim();
            }
        }
        return null;
    }

    private String normalizeBillingInterval(String rawInterval) {
        if (rawInterval == null || rawInterval.isBlank()) return "monthly";
        String lower = rawInterval.trim().toLowerCase();
        if ("year".equals(lower) || "yearly".equals(lower) || "annual".equals(lower)) {
            return "yearly";
        }
        return "monthly";
    }

    private Subscription resolveSubscriptionForInvoice(JsonNode invoiceObj) {
        if (invoiceObj == null) return null;
        String subId = invoiceObj.path("subscription").asText(null);
        if (subId == null || subId.isBlank()) {
            subId = invoiceObj.path("parent").path("subscription_details").path("subscription").asText(null);
        }
        String customerId = invoiceObj.path("customer").asText(null);
        String userId = invoiceObj.path("metadata").path("userId").asText(null);
        if (userId == null || userId.isBlank()) {
            userId = invoiceObj.path("subscription_details").path("metadata").path("userId").asText(null);
        }

        if (subId != null && !subId.isBlank()) {
            var bySub = subscriptionRepository.findByStripeSubscriptionId(subId);
            if (bySub.isPresent()) return bySub.get();
        }
        if (customerId != null && !customerId.isBlank()) {
            var byCus = subscriptionRepository.findByStripeCustomerId(customerId);
            if (byCus.isPresent()) return byCus.get();
        }
        if (userId != null && !userId.isBlank()) {
            var byUser = subscriptionRepository.findByUserId(userId);
            if (byUser.isPresent()) return byUser.get();
        }
        return null;
    }

    private String extractInvoiceLinePriceId(JsonNode invoiceObj) {
        if (invoiceObj == null) return null;
        JsonNode linesData = invoiceObj.path("lines").path("data");
        if (linesData.isArray() && !linesData.isEmpty()) {
            JsonNode firstLine = linesData.get(0);
            String priceId = firstLine.path("price").path("id").asText(null);
            if (priceId != null && !priceId.isBlank()) {
                return priceId.trim();
            }
            String planId = firstLine.path("plan").path("id").asText(null);
            if (planId != null && !planId.isBlank()) {
                return planId.trim();
            }
        }
        return null;
    }

    @Transactional
    public void handleInvoicePaid(JsonNode invoiceObj) {
        Subscription resolved = resolveSubscriptionForInvoice(invoiceObj);
        String userId = resolved != null ? resolved.getUserId() : invoiceObj.path("metadata").path("userId").asText(null);
        if (userId == null || userId.isBlank()) {
            log.warn("invoice.paid missing subscription/customer mapping");
            return;
        }

        String customerId = invoiceObj.path("customer").asText(null);
        String subId = invoiceObj.path("subscription").asText(null);
        if (subId == null || subId.isBlank()) {
            subId = invoiceObj.path("parent").path("subscription_details").path("subscription").asText(null);
        }

        String linePriceId = extractInvoiceLinePriceId(invoiceObj);
        var resolvedPrice = stripeProperties.resolveTierAndIntervalByPriceId(linePriceId);

        String tier;
        String interval;
        if (resolvedPrice.isPresent()) {
            tier = resolvedPrice.get().tier();
            interval = resolvedPrice.get().interval();
        } else {
            String metaTier = invoiceObj.path("metadata").path("tier").asText(null);
            if (metaTier == null || metaTier.isBlank()) {
                metaTier = invoiceObj.path("subscription_details").path("metadata").path("tier").asText(null);
            }
            if (metaTier != null && !metaTier.isBlank()) {
                tier = metaTier.trim().toLowerCase();
            } else if (resolved != null && resolved.getTier() != null && !resolved.getTier().isBlank() && !"free".equalsIgnoreCase(resolved.getTier())) {
                tier = resolved.getTier().trim().toLowerCase();
            } else {
                tier = "builder";
            }

            String metaInterval = invoiceObj.path("metadata").path("interval").asText(null);
            if (metaInterval == null || metaInterval.isBlank()) {
                metaInterval = invoiceObj.path("subscription_details").path("metadata").path("interval").asText(null);
            }
            if (metaInterval != null && !metaInterval.isBlank()) {
                interval = normalizeBillingInterval(metaInterval);
            } else if (resolved != null && resolved.getBillingInterval() != null && !resolved.getBillingInterval().isBlank()) {
                interval = normalizeBillingInterval(resolved.getBillingInterval());
            } else {
                interval = "monthly";
            }
        }

        applyTierUpdate(userId, tier, interval, customerId, subId, "active");
    }

    @Transactional
    public void handleInvoicePaymentFailed(JsonNode invoiceObj) {
        Subscription resolved = resolveSubscriptionForInvoice(invoiceObj);
        String userId = resolved != null ? resolved.getUserId() : invoiceObj.path("metadata").path("userId").asText(null);
        if (userId == null || userId.isBlank()) {
            log.warn("invoice.payment_failed missing subscription/customer mapping");
            return;
        }

        String customerId = invoiceObj.path("customer").asText(null);
        String subId = invoiceObj.path("subscription").asText(null);
        if (subId == null || subId.isBlank()) {
            subId = invoiceObj.path("parent").path("subscription_details").path("subscription").asText(null);
        }

        Subscription sub = lockedSubscription(userId);
        String existingTier = sub.getTier() != null ? sub.getTier() : "free";
        String existingInterval = sub.getBillingInterval() != null ? sub.getBillingInterval() : "monthly";
        applyTierUpdate(userId, existingTier, existingInterval, customerId, subId, "past_due");
    }

    @Transactional
    public void handleSubscriptionDeleted(JsonNode subscriptionObj) {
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

    @Transactional
    public void applyTierUpdate(String userId, String tier, String interval) {
        applyTierUpdate(userId, tier, interval, null, null, "active");
    }

    @Transactional
    public void applyTierUpdate(String userId, String tier, String interval, String customerId, String subscriptionId, String stripeStatus) {
        String normalizedTier = tier != null ? tier.toLowerCase().trim() : "free";
        String normalizedInterval = interval != null ? interval.toLowerCase().trim() : "monthly";

        int credits = getDailyCreditsForTier(normalizedTier);

        Subscription sub = lockedSubscription(userId);

        String previousTier = sub.getTier() != null ? sub.getTier().toLowerCase().trim() : "free";
        int previousTierCredits = getDailyCreditsForTier(previousTier);
        boolean wasActive = isEntitlementActive(sub);

        String effectiveNewStatus = stripeStatus != null ? stripeStatus : sub.getStripeStatus();
        boolean willBeActive = effectiveNewStatus == null
                || "active".equalsIgnoreCase(effectiveNewStatus)
                || "trialing".equalsIgnoreCase(effectiveNewStatus);

        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneOffset.UTC);
        boolean needsDailyReset = sub.getLastCreditReset() == null || sub.getLastCreditReset().isBefore(today);
        boolean isHigherTier = credits > previousTierCredits;
        boolean transitionedToActive = !wasActive && willBeActive;

        sub.setTier(normalizedTier);
        sub.setBillingInterval(normalizedInterval);
        sub.setCreditsTotal(credits);

        if (willBeActive && (isHigherTier || transitionedToActive || needsDailyReset)) {
            sub.setCreditsRemaining(credits);
            sub.setLastCreditReset(today);
        } else if ("free".equalsIgnoreCase(normalizedTier) && needsDailyReset) {
            sub.setCreditsRemaining(credits);
            sub.setLastCreditReset(today);
        } else {
            sub.setCreditsRemaining(Math.min(sub.getCreditsRemaining(), credits));
            if (sub.getLastCreditReset() == null) {
                sub.setLastCreditReset(today);
            }
        }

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
        if (isHigherTier && metrics != null) metrics.recordSubscriptionUpgraded();

        log.info("Updated subscription for user {}: tier={}, interval={}, credits={}/{}, customer={}, sub={}, status={}",
                userId, normalizedTier, normalizedInterval, sub.getCreditsRemaining(), credits, customerId, subscriptionId, stripeStatus);
    }

    public SubscriptionDto toDto(Subscription sub) {
        boolean active = isEntitlementActive(sub);
        boolean paidActive = active && !"free".equalsIgnoreCase(sub.getTier());
        boolean proOrTeamActive = active && ("pro".equalsIgnoreCase(sub.getTier()) || "team".equalsIgnoreCase(sub.getTier()));
        boolean teamActive = active && "team".equalsIgnoreCase(sub.getTier());
        List<SubscriptionLimitDto> limits = List.of(
                new SubscriptionLimitDto("research_unlimited", "Unlimited Market Research", paidActive, null),
                new SubscriptionLimitDto("experiments_unlimited", "Unlimited Experiments", paidActive, null),
                new SubscriptionLimitDto("landing_pages_create", "Create Validation Landing Pages", paidActive, null),
                new SubscriptionLimitDto("landing_pages_publish", "Public Landing Pages", paidActive, null),
                new SubscriptionLimitDto("prospect_qualification", "Prospect Matrix", proOrTeamActive, null),
                new SubscriptionLimitDto("outreach_campaign_approval", "Outreach Email Campaigns", proOrTeamActive, null),
                new SubscriptionLimitDto("team_collaboration", "Multi-seat Workspaces", teamActive, null)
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
}
