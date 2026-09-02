package dev.analyzr.api.subscription;

import dev.analyzr.domain.subscription.Subscription;
import dev.analyzr.domain.subscription.SubscriptionRepository;
import dev.analyzr.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/subscription")
public class SubscriptionController {

    private final SubscriptionRepository subscriptionRepository;

    public SubscriptionController(SubscriptionRepository subscriptionRepository) {
        this.subscriptionRepository = subscriptionRepository;
    }

    public record SubscriptionLimitDto(String key, String label, boolean included, String note) {}

    public record SubscriptionDto(
            String tier,
            String interval,
            int creditsRemaining,
            int creditsTotal,
            List<SubscriptionLimitDto> limits
    ) {}

    public record CheckoutReq(String tier, String interval) {}

    public record CheckoutRes(String checkoutUrl, String sessionId) {}

    @GetMapping
    public ResponseEntity<SubscriptionDto> getSubscription(@AuthenticationPrincipal AuthenticatedUser user) {
        Subscription sub = subscriptionRepository.findByUserId(user.userId())
                .orElseGet(() -> {
                    Subscription newSub = new Subscription();
                    newSub.setUserId(user.userId());
                    newSub.setTier("free");
                    newSub.setCreditsRemaining(25);
                    newSub.setCreditsTotal(25);
                    return subscriptionRepository.save(newSub);
                });

        return ResponseEntity.ok(toDto(sub));
    }

    @PostMapping("/checkout")
    public ResponseEntity<CheckoutRes> beginCheckout(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestBody CheckoutReq req
    ) {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Boolean>> stripeWebhook() {
        return ResponseEntity.status(HttpStatus.NOT_IMPLEMENTED).build();
    }

    private SubscriptionDto toDto(Subscription sub) {
        List<SubscriptionLimitDto> limits = List.of(
                new SubscriptionLimitDto("research_unlimited", "Unlimited Market Research", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("experiments_unlimited", "Unlimited Experiments", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("landing_pages_publish", "Public Landing Pages", !"free".equals(sub.getTier()), null),
                new SubscriptionLimitDto("prospect_qualification", "Prospect Matrix", "pro".equals(sub.getTier()) || "team".equals(sub.getTier()), null),
                new SubscriptionLimitDto("outreach_campaign_approval", "Outreach Campaigns", "pro".equals(sub.getTier()) || "team".equals(sub.getTier()), null),
                new SubscriptionLimitDto("team_collaboration", "Multi-seat Workspaces", "team".equals(sub.getTier()), null)
        );

        return new SubscriptionDto(
                sub.getTier(),
                sub.getBillingInterval() != null ? sub.getBillingInterval() : "monthly",
                sub.getCreditsRemaining(),
                sub.getCreditsTotal(),
                limits
        );
    }
}
