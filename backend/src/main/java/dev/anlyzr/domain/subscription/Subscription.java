package dev.anlyzr.domain.subscription;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;

@Entity
@Table(name = "subscriptions")
public class Subscription {

    @Id
    private String id;

    @Column(name = "user_id", nullable = false, unique = true)
    private String userId;

    @Column(nullable = false)
    private String tier = "free";

    @Column(name = "billing_interval")
    private String billingInterval;

    @Column(name = "credits_remaining", nullable = false)
    private int creditsRemaining = 25;

    @Column(name = "credits_total", nullable = false)
    private int creditsTotal = 25;

    @Column(name = "last_credit_reset")
    private java.time.LocalDate lastCreditReset;

    @Column(name = "stripe_customer_id")
    private String stripeCustomerId;

    @Column(name = "stripe_subscription_id")
    private String stripeSubscriptionId;

    @Column(name = "stripe_status")
    private String stripeStatus;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (lastCreditReset == null) lastCreditReset = java.time.LocalDate.now(java.time.ZoneOffset.UTC);
    }

    // Getters and setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getTier() { return tier; }
    public void setTier(String tier) { this.tier = tier; }
    public String getBillingInterval() { return billingInterval; }
    public void setBillingInterval(String billingInterval) { this.billingInterval = billingInterval; }
    public int getCreditsRemaining() { return creditsRemaining; }
    public void setCreditsRemaining(int creditsRemaining) { this.creditsRemaining = creditsRemaining; }
    public int getCreditsTotal() { return creditsTotal; }
    public void setCreditsTotal(int creditsTotal) { this.creditsTotal = creditsTotal; }
    public java.time.LocalDate getLastCreditReset() { return lastCreditReset; }
    public void setLastCreditReset(java.time.LocalDate lastCreditReset) { this.lastCreditReset = lastCreditReset; }
    public String getStripeCustomerId() { return stripeCustomerId; }
    public void setStripeCustomerId(String stripeCustomerId) { this.stripeCustomerId = stripeCustomerId; }
    public String getStripeSubscriptionId() { return stripeSubscriptionId; }
    public void setStripeSubscriptionId(String stripeSubscriptionId) { this.stripeSubscriptionId = stripeSubscriptionId; }
    public String getStripeStatus() { return stripeStatus; }
    public void setStripeStatus(String stripeStatus) { this.stripeStatus = stripeStatus; }
}
