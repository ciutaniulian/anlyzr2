# Production Setup Guide: Stripe Billing & Email Service

This guide outlines the production deployment, environment configuration, Stripe dashboard configuration, and email service setup for Anlyzr.

---

## 1. Overview of Production Integrations

Anlyzr provides:
1. **Recurring Billing via Stripe**:
   - Hosted Stripe Checkout session creation with customer association and plan metadata.
   - Cryptographically verified Stripe webhook ingestion using HMAC-SHA256 signature verification (`Stripe-Signature` header).
   - Idempotent event processing for:
     - `checkout.session.completed`
     - `customer.subscription.created`
     - `customer.subscription.updated`
     - `customer.subscription.deleted`
   - Automated tier provisioning, plan upgrades/downgrades, and cancellation reversion to the free plan.
   - Safe local mock adapter for development and testing when `STRIPE_API_KEY` is omitted or set to `test`/`mock`.
   - Fail-fast validation in the `prod` profile requiring live Stripe credentials.

2. **Authentication & Password Reset**:
   - Time-limited, single-use, cryptographically secure 32-byte tokens (`SecureRandom` with URL-safe Base64 encoding).
   - `POST /api/auth/forgot-password` with email-enumeration mitigation (uniform 200 OK responses).
   - `POST /api/auth/reset-password` with token validation, password hashing (`BCrypt`), and immediate token invalidation.
   - Modular email delivery supporting local console logging, SMTP, and SendGrid REST API dispatch.

---

## 2. Environment Variables Reference

For Docker Compose deployments, copy `.env.production.example` to an untracked
`.env.production` file beside `docker-compose.production.yml`. Docker Compose
receives it explicitly with `--env-file`; it is not part of either Docker build
context. Other deployment platforms must inject the same variable names through
their native secret and environment configuration.

```bash
cp .env.production.example .env.production
chmod 600 .env.production
# Fill every value marked REQUIRED before continuing.
docker compose --env-file .env.production -f docker-compose.production.yml config
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Do not rename variables in `.env.production`: the names below are the runtime
contract consumed by the Spring application.

### Stripe Configuration

| Variable | Required in Prod | Description | Format / Example |
| :--- | :--- | :--- | :--- |
| `STRIPE_API_KEY` | **Yes** | Stripe Restricted Secret Key | `rk_live_...` or `sk_live_...` |
| `STRIPE_WEBHOOK_SECRET` | **Yes** | Webhook Endpoint Signing Secret | `whsec_...` |
| `STRIPE_SUCCESS_URL` | Optional | Custom post-checkout redirect URL | `https://app.anlyzr.dev/settings?checkout=success` |
| `STRIPE_CANCEL_URL` | Optional | Custom checkout cancellation redirect URL | `https://app.anlyzr.dev/settings?checkout=cancel` |
| `STRIPE_PRICE_BUILDER_MONTHLY` | **Yes** | Recurring Price ID for Builder monthly plan | `price_...` |
| `STRIPE_PRICE_BUILDER_YEARLY` | **Yes** | Recurring Price ID for Builder yearly plan | `price_...` |
| `STRIPE_PRICE_PRO_MONTHLY` | **Yes** | Recurring Price ID for Pro monthly plan | `price_...` |
| `STRIPE_PRICE_PRO_YEARLY` | **Yes** | Recurring Price ID for Pro yearly plan | `price_...` |
| `STRIPE_PRICE_TEAM_MONTHLY` | **Yes** | Recurring Price ID for Team monthly plan | `price_...` |
| `STRIPE_PRICE_TEAM_YEARLY` | **Yes** | Recurring Price ID for Team yearly plan | `price_...` |

> [!IMPORTANT]
> Use Stripe **Restricted Keys** (`rk_live_...`) with minimal required permissions rather than full access root keys:
> - `Checkout Sessions`: Write
> - `Subscriptions`: Read
> - `Customers`: Read/Write

### Email & Application Configuration

| Variable | Required in Prod | Description | Default / Example |
| :--- | :--- | :--- | :--- |
| `EMAIL_PROVIDER` | **Yes** | Dispatch provider (`smtp` or `sendgrid`). `console` is rejected when sending under the prod profile. | `smtp` |
| `SMTP_HOST` | If `smtp` | Outgoing SMTP server hostname | e.g. `smtp.sendgrid.net`, `email-smtp.us-east-1.amazonaws.com` |
| `SMTP_PORT` | If `smtp` | Outgoing SMTP port (STARTTLS recommended) | `587` |
| `SMTP_USER` | If `smtp` | SMTP username or API user | e.g. `apikey` (SendGrid) |
| `SMTP_PASS` | If `smtp` | SMTP password or API token | Provider secret token |
| `SENDGRID_API_KEY` | If `sendgrid` | SendGrid v3 API key with Mail Send permission | `SG....` |
| `EMAIL_FROM` | **Yes** | Verified sender email address | `no-reply@yourdomain.com` |
| `EMAIL_FROM_NAME` | Optional | Sender display name | `Anlyzr Security` |
| `APP_BASE_URL` | **Yes** | Public frontend application base URL | `https://app.anlyzr.dev` |
| `OUTREACH_INBOUND_WEBHOOK_ENABLED` | No | Inbound reply processing. Keep `false` until MX routing and provider authentication are configured. | `false` |
| `OUTREACH_REPLY_DOMAIN` | If inbound enabled | Domain receiving tagged replies; configure its MX in SendGrid Inbound Parse. | `replies.example.com` |
| `OUTREACH_INBOUND_WEBHOOK_SECRET` | If inbound enabled | Random secret included as `key` in the inbound webhook URL. | 32+ random characters |

Open/click tracking is NOT_IMPLEMENTED. The outreach status API reports `trackingSupported=false` and `trackingEnabled=false`; the legacy `OUTREACH_TRACKING_ENABLED` flag cannot enable tracking. Outbound messages contain no Anlyzr tracking pixels or rewritten tracking links. Any future tracking mechanism requires an explicit consent/privacy design and verification before it can be advertised as supported.

### Cheapest small-volume setup: Resend + on-demand synthesis

Resend's free tier currently allows 3,000 emails per month, capped at 100 per day.
Use the existing SMTP sender with `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.resend.com`,
`SMTP_PORT=587`, `SMTP_USER=resend`, and `SMTP_PASS=<Resend API key>`.
Set `RESEND_API_KEY` to the same key. Verify `EMAIL_FROM` in Resend.

Create a Resend receiving domain or inbox, set `OUTREACH_REPLY_DOMAIN` to that domain,
and subscribe its `email.received` webhook to
`https://YOUR_API/api/webhooks/email/resend`. Set `RESEND_WEBHOOK_SECRET` to the
webhook's `whsec_...` signing secret, then enable `OUTREACH_INBOUND_WEBHOOK_ENABLED`.
The app verifies each webhook, fetches the email body, matches it to a sent prospect,
and records its evidence once. The Replies tab offers **Synthesize feedback**; it
calls GPT-6 Luna only when replies have changed and persists the result. Set
`ANLYZR_REPLY_AI_API_KEY` to an OpenAI API key (or reuse
`ANLYZR_BOARD_OPENAI_API_KEY`). No AI call runs on every page load or webhook.

The SendGrid Inbound Parse route remains available as an alternative:

For reply ingestion, configure SendGrid Inbound Parse for `OUTREACH_REPLY_DOMAIN`
and point it to `https://YOUR_API/api/webhooks/email/inbound?key=YOUR_SECRET`.
Outbound campaign messages then use `reply+CAMPAIGN_ID@OUTREACH_REPLY_DOMAIN`
as Reply-To. Only replies from recipients with a sent delivery are ingested;
the provider's `Message-ID` prevents duplicate evidence on retries. Keep the
webhook URL and secret private and enable `OUTREACH_INBOUND_WEBHOOK_ENABLED`
only after the domain and route work.

### Optional validation-board services

The production defaults are deliberately conservative:

- `ANLYZR_BOARD_PROVIDER=disabled`
- `ANLYZR_BOARD_WORKER_ENABLED=false`
- `ANLYZR_BOARD_SQS_ENABLED=false`
- `OUTREACH_INBOUND_WEBHOOK_ENABLED=false`

To enable the OpenAI board later, set `ANLYZR_BOARD_PROVIDER=openai`, provide
`ANLYZR_BOARD_OPENAI_API_KEY`, and set `ANLYZR_BOARD_WORKER_ENABLED=true` in
the same deployment. SQS stays disabled until a queue and AWS credentials are
deliberately provisioned.

---

## 3. Stripe Dashboard Step-by-Step Setup

### Step 1: Create Products and Prices
1. Log in to the [Stripe Dashboard](https://dashboard.stripe.com/).
2. Navigate to **Product Catalog** (`/products`) and create three recurring products:
   - **Anlyzr Builder**:
     - Monthly price: \$29.00 / month recurring. Copy the Price ID (`price_...`) to `STRIPE_PRICE_BUILDER_MONTHLY`.
     - Yearly price: \$288.00 / year recurring (\$24/mo). Copy the Price ID to `STRIPE_PRICE_BUILDER_YEARLY`.
   - **Anlyzr Pro**:
     - Monthly price: \$79.00 / month recurring. Copy the Price ID to `STRIPE_PRICE_PRO_MONTHLY`.
     - Yearly price: \$780.00 / year recurring (\$65/mo). Copy the Price ID to `STRIPE_PRICE_PRO_YEARLY`.
   - **Anlyzr Team**:
     - Monthly price: \$199.00 / month recurring. Copy the Price ID to `STRIPE_PRICE_TEAM_MONTHLY`.
     - Yearly price: \$1,920.00 / year recurring (\$160/mo). Copy the Price ID to `STRIPE_PRICE_TEAM_YEARLY`.

### Step 2: Configure Webhook Endpoint
1. Navigate to **Developers > Webhooks** (`/webhooks`).
2. Click **Add endpoint**.
3. **Endpoint URL**: Enter your production API URL:
   ```
   https://api.yourdomain.com/api/subscription/webhook
   ```
   *(Or `https://yourdomain.com/api/subscription/webhook` if reverse-proxied).*
4. **Events to send**: Select the following 4 events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
5. Click **Add endpoint**.
6. On the webhook details page, click **Reveal signing secret** under *Signing secret*.
7. Copy the value starting with `whsec_...` and set it as `STRIPE_WEBHOOK_SECRET` in your environment.

### Step 3: Customer Portal (Optional)
If enabling the Stripe Customer Portal for self-service invoice downloads:
1. Navigate to **Settings > Customer portal**.
2. Activate invoice history and subscription management options matching your terms of service.

---

## 4. Email Delivery Step-by-Step Setup

Anlyzr sends time-limited password reset links containing a single-use token:
```
${APP_BASE_URL}/forgot-password?token=${TOKEN}
```

### Option A: SMTP (SendGrid, AWS SES, Postmark, Mailgun)
1. Verify your sending domain (configure DNS SPF, DKIM, and DMARC records).
2. Generate an SMTP credential pair:
   - **SendGrid**: Host `smtp.sendgrid.net`, Port `587`, Username `apikey`, Password `<SENDGRID_API_KEY>`.
   - **AWS SES**: Generate SMTP credentials in the SES console, Host `email-smtp.<region>.amazonaws.com`, Port `587`.
3. Set environment variables:
   ```bash
   EMAIL_PROVIDER=smtp
   SMTP_HOST=smtp.sendgrid.net
   SMTP_PORT=587
   SMTP_USER=apikey
   SMTP_PASS=<your_smtp_key>
   EMAIL_FROM=support@anlyzr.dev
   EMAIL_FROM_NAME=Anlyzr
   APP_BASE_URL=https://app.anlyzr.dev
   ```

### Option B: SendGrid REST API
1. Create an API Key in SendGrid with **Restricted Access > Mail Send**.
2. Set environment variables:
   ```bash
   EMAIL_PROVIDER=sendgrid
   SENDGRID_API_KEY=<your_sendgrid_api_key>
   EMAIL_FROM=support@anlyzr.dev
   EMAIL_FROM_NAME=Anlyzr
   APP_BASE_URL=https://app.anlyzr.dev
   ```

### Option C: Local Development & Staging Simulation
In local and non-prod development environments:
```bash
EMAIL_PROVIDER=console
```
Password reset tokens and URLs are printed to application logs with no external network calls required.

---

## 5. Security Principles & Hardening

1. **Email Enumeration Mitigation**:
   - `POST /api/auth/forgot-password` returns `200 OK` with an identical response message whether the email exists in the database or not. This prevents attackers from probing which users are registered.

2. **Constant-Time Signature Verification**:
   - Webhook signatures are verified using constant-time byte comparison (`MessageDigest.isEqual`) to prevent timing side-channel attacks.

3. **Replay Attack Prevention**:
   - The timestamp from the `Stripe-Signature` header is checked against the current server time with a strict 300-second (5-minute) tolerance window.

4. **Idempotency Safeguard**:
   - Stripe may deliver the same event multiple times. The backend records processed event IDs persistently in the `stripe_events` database table (Flyway migration `V8__stripe_events.sql`) to guarantee that credit allocations and tier modifications are applied exactly once per event across restarts and multi-instance deployments. Failed webhook processing does not mark events as complete, preserving Stripe retry eligibility.

5. **Token Security**:
   - Reset tokens use 32 cryptographically secure random bytes (`java.security.SecureRandom`) formatted in URL-safe Base64.
   - Raw tokens are NEVER stored in the database. Only a SHA-256 hash is persisted in `password_reset_tokens` (Flyway migration `V7__password_reset_tokens.sql`).
   - Tokens have a 15-minute time-to-live (TTL).
   - Tokens are invalidated immediately upon first use (`used = true`) and cannot be replayed.
   - Passwords must be at least 8 characters and are hashed using `BCrypt`.

---

## 6. Pre-Launch Verification Checklist

Before taking production live:

- [ ] `.env.production` is mode `600`, is ignored by Git, and is passed with `--env-file`.
- [ ] `SPRING_PROFILES_ACTIVE=prod` is set on the container/server.
- [ ] `STRIPE_API_KEY` is populated with a live key (`sk_live_...` or `rk_live_...`).
- [ ] `STRIPE_WEBHOOK_SECRET` matches the webhook signing secret in the Stripe dashboard (`whsec_...`).
- [ ] All 6 `STRIPE_PRICE_*` variables match live price IDs from Stripe Product Catalog.
- [ ] Webhook endpoint is reachable from the public internet with a valid SSL/TLS certificate.
- [ ] Trigger a test webhook via Stripe CLI (`stripe trigger checkout.session.completed`) and confirm HTTP 200 response in server logs.
- [ ] `APP_BASE_URL` uses `https://` with no trailing slash.
- [ ] `EMAIL_PROVIDER` is explicitly `smtp` or `sendgrid`; it is never `console` in production.
- [ ] `ANLYZR_BOARD_PROVIDER=disabled`, `ANLYZR_BOARD_SQS_ENABLED=false`, and `OUTREACH_INBOUND_WEBHOOK_ENABLED=false` unless each service was deliberately provisioned.
- [ ] Request a password reset email via `/forgot-password` and verify delivery, link formatting, and token consumption.
- [ ] Confirm no secrets or API keys are committed to source control or public repos.
