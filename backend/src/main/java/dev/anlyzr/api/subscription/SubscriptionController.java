package dev.anlyzr.api.subscription;

import dev.anlyzr.security.AuthenticatedUser;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/subscription")
public class SubscriptionController {

    private static final Logger log = LoggerFactory.getLogger(SubscriptionController.class);

    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    public record SubscriptionLimitDto(String key, String label, boolean included, String note) {}

    public record SubscriptionDto(
            String tier,
            String interval,
            int creditsRemaining,
            int creditsTotal,
            boolean hasPaymentMethod,
            String status,
            List<SubscriptionLimitDto> limits
    ) {}

    public record CheckoutReq(String tier, String interval) {}

    public record CheckoutRes(String checkoutUrl, String sessionId) {}

    public record PortalRes(String portalUrl) {}

    @GetMapping
    public ResponseEntity<SubscriptionDto> getSubscription(@AuthenticationPrincipal AuthenticatedUser user) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        return ResponseEntity.ok(subscriptionService.getSubscriptionDto(user.userId()));
    }

    @PostMapping("/checkout")
    public ResponseEntity<CheckoutRes> beginCheckout(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody CheckoutReq req
    ) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        try {
            CheckoutRes response = subscriptionService.createCheckoutSession(user.userId(), user.email(), req);
            return ResponseEntity.ok(response);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (Exception e) {
            log.error("Failed to begin subscription checkout: {}", e.getMessage(), e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Checkout initialization failed");
        }
    }

    @PostMapping("/portal")
    public ResponseEntity<PortalRes> openBillingPortal(@AuthenticationPrincipal AuthenticatedUser user) {
        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }

        try {
            String portalUrl = subscriptionService.createCustomerPortalSession(user.userId());
            return ResponseEntity.ok(new PortalRes(portalUrl));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (Exception e) {
            log.error("Failed to create billing portal session for user {}: {}", user.userId(), e.getMessage(), e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Billing portal session creation failed");
        }
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Boolean>> stripeWebhook(
            @RequestBody String payload,
            @RequestHeader(value = "Stripe-Signature", required = false) String signatureHeader
    ) {
        try {
            boolean processed = subscriptionService.processWebhook(payload, signatureHeader);
            return ResponseEntity.ok(Map.of("received", processed));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (IllegalArgumentException e) {
            log.warn("Invalid webhook payload or signature: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (Exception e) {
            log.error("Internal error processing webhook: {}", e.getMessage(), e);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Webhook processing error");
        }
    }
}
