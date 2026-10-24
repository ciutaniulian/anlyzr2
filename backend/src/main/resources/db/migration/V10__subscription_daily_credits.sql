-- V10__subscription_daily_credits.sql
-- Track daily credit resets for recurring daily subscription quotas
ALTER TABLE subscriptions ADD COLUMN last_credit_reset DATE DEFAULT CURRENT_DATE;
