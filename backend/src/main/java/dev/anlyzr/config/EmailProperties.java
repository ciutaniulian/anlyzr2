package dev.anlyzr.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class EmailProperties {

    @Value("${EMAIL_PROVIDER:console}")
    private String provider;

    @Value("${SMTP_HOST:}")
    private String host;

    @Value("${SMTP_PORT:587}")
    private int port;

    @Value("${SMTP_USER:}")
    private String username;

    @Value("${SMTP_PASS:}")
    private String password;

    @Value("${EMAIL_FROM:support@anlyzr.dev}")
    private String fromAddress;

    @Value("${EMAIL_FROM_NAME:Anlyzr}")
    private String fromName;

    @Value("${APP_BASE_URL:http://localhost:5173}")
    private String appBaseUrl;

    @Value("${SENDGRID_API_KEY:}")
    private String sendgridApiKey;

    // ---- Outreach campaign dispatcher settings ----

    /** Max outreach emails dispatched per hour per project (default 50). */
    @Value("${OUTREACH_RATE_LIMIT_PER_HOUR:50}")
    private int outreachRateLimitPerHour;

    /** Server availability gate; each campaign must also explicitly opt in. */
    @Value("${OUTREACH_TRACKING_ENABLED:false}")
    private boolean outreachTrackingEnabled;

    /** Max total attempts, including explicit retries of provider-confirmed unsent email. */
    @Value("${OUTREACH_MAX_RETRIES:3}")
    private int outreachMaxRetries;

    /** Enable inbound reply webhook processing (requires DNS MX routing — default false). */
    @Value("${OUTREACH_INBOUND_WEBHOOK_ENABLED:false}")
    private boolean outreachInboundWebhookEnabled;

    @Value("${OUTREACH_REPLY_DOMAIN:}")
    private String outreachReplyDomain;

    @Value("${OUTREACH_INBOUND_WEBHOOK_SECRET:}")
    private String outreachInboundWebhookSecret;

    @Value("${RESEND_API_KEY:}")
    private String resendApiKey;

    @Value("${RESEND_WEBHOOK_SECRET:}")
    private String resendWebhookSecret;

    public String getProvider() {
        return provider != null ? provider.trim().toLowerCase() : "console";
    }

    public String getHost() { return host; }
    public int getPort() { return port; }
    public String getUsername() { return username; }
    public String getPassword() { return password; }
    public String getFromAddress() { return fromAddress; }
    public String getFromName() { return fromName; }
    public String getAppBaseUrl() {
        if (appBaseUrl != null && !appBaseUrl.isBlank()) {
            return appBaseUrl.replaceAll("/+$", "");
        }
        return "http://localhost:5173";
    }
    public String getSendgridApiKey() { return sendgridApiKey; }
    public int getOutreachRateLimitPerHour() { return outreachRateLimitPerHour; }
    public boolean isOutreachTrackingEnabled() { return outreachTrackingEnabled; }
    public int getOutreachMaxRetries() { return outreachMaxRetries; }
    public boolean isOutreachInboundWebhookEnabled() { return outreachInboundWebhookEnabled; }
    public String getOutreachReplyDomain() { return outreachReplyDomain; }
    public String getOutreachInboundWebhookSecret() { return outreachInboundWebhookSecret; }
    public String getResendApiKey() { return resendApiKey; }
    public String getResendWebhookSecret() { return resendWebhookSecret; }
}

