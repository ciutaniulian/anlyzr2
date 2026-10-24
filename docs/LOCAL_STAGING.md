# Local staging with sandbox providers

This setup is for this computer. It uses the existing local Spring `dev` profile, persistent PostgreSQL, HTTP on loopback and the real provider adapters. It is not a public HTTPS deployment or production acceptance.

The Compose project is always `anlyzr-staging`. Its named database volume is separate from ordinary development and production projects. Only the frontend is published, at `http://127.0.0.1:15176`; PostgreSQL and the backend remain inside the Compose network.

## Configure

From PowerShell at the repository root:

```powershell
npm run staging:init
```

This creates ignored `.env.staging` with separate random database/JWT secrets and preserves an existing file. Fill the remaining values there. Never put backend provider keys in `VITE_` variables or paste them into chat.

For this setup session, an optional six-stage assistant is available:

```powershell
wsl -d Ubuntu -- bash /mnt/d/anlyzr2/output/staging-setup-20261017.sh
```

It guides Stripe sandbox credentials, six subscription price IDs, local webhook forwarding, OpenAI, Tavily and SendGrid. Secret input is hidden; values stay in `.env.staging`. It makes no provider API requests or deployment itself. It has passed syntax checks; it was not run with a user's credentials. The helper uses the unchanged [Wizard skill library](C:/Users/ciuta/.agents/skills/wizard/template.sh).

- **Stripe:** select a sandbox and use its `sk_test_` or restricted `rk_test_` key, six recurring price IDs (Builder/Pro/Team, monthly/yearly), and the signing secret from Stripe CLI. A price ID's shape cannot prove which account owns it; the sandbox key determines the Stripe environment. See [Stripe keys](https://docs.stripe.com/keys) and [prices](https://docs.stripe.com/products-prices/manage-prices).
- **Webhooks:** the [Stripe CLI](https://docs.stripe.com/cli) has been checked locally (`1.54.0`) through npm. In a separate PowerShell terminal, run `npx --yes @stripe/cli@1.54.0 login`, select the same sandbox, then keep `npx --yes @stripe/cli@1.54.0 listen --forward-to http://127.0.0.1:15176/api/subscription/webhook` running. Copy its `whsec_` secret. Do not use `--live`. If the listener's secret changes, update `.env.staging` and recreate the backend with `npm run staging:up`.
- **OpenAI:** use a dedicated project's server-side API key in `ANLYZR_BOARD_OPENAI_API_KEY`. The same key is passed to reply synthesis. The existing configured model remains `gpt-4o-mini`; the guide does not change model choice. See the [official OpenAI quickstart](https://developers.openai.com/api/docs/quickstart). Configure account budgets before making requests; API usage can incur charges.
- **Tavily:** obtain a search key from the [Tavily dashboard](https://app.tavily.com/); see its [quickstart](https://docs.tavily.com/documentation/quickstart).
- **Email:** the guided path uses a SendGrid test account, a key with Mail Send permission and a verified sender. SMTP with a valid TLS server is also supported by filling `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`. Use an inbox you control for delivery tests. See [SendGrid keys](https://www.twilio.com/docs/sendgrid/ui/account-and-settings/api-keys) and [sender verification](https://www.twilio.com/docs/sendgrid/ui/sending-email/sender-verification).

Inbound reply webhooks, SQS and open/click tracking are not activated by this local setup. Stripe CLI forwards only Stripe events. Open/click tracking remains unimplemented.

## Check and start

```powershell
npm run staging:check
npm run staging:up
```

The preflight checks effective configuration, including environment-variable overrides. It refuses live/mock Stripe keys, missing providers, shared/short local secrets and incomplete price mappings without printing secret values. Passing this check proves configuration shape, not provider authentication or successful delivery. Startup uses same-origin `/api` routing through the actual Nginx container.

To stop the staging services while keeping database contents:

```powershell
npm run staging:down
```

## Acceptance after accounts are configured

Verify registration/login and actual password-reset delivery to your test inbox, source-backed research, a completed OpenAI board run, Stripe sandbox checkout plus signed webhook and entitlement change, customer portal/cancellation, and team invitation acceptance/revocation. Record provider outcomes and retries before claiming readiness. The currently verified local-provider/container results do not substitute for these account-dependent checks.
