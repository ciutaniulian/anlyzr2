-- V12__subscription_stripe_fields.sql
-- Store Stripe Customer ID, Stripe Subscription ID, and Stripe billing status for webhook reconciliation and self-service Customer Portal management

ALTER TABLE subscriptions ADD COLUMN stripe_customer_id VARCHAR(255);
ALTER TABLE subscriptions ADD COLUMN stripe_subscription_id VARCHAR(255);
ALTER TABLE subscriptions ADD COLUMN stripe_status VARCHAR(64);

CREATE INDEX idx_subscriptions_stripe_customer ON subscriptions(stripe_customer_id);
CREATE INDEX idx_subscriptions_stripe_sub ON subscriptions(stripe_subscription_id);
