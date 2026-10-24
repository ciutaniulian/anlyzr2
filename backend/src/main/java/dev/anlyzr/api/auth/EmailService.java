package dev.anlyzr.api.auth;

public interface EmailService {
    void sendPasswordResetEmail(String toEmail, String resetToken, String resetUrl);

    void sendTeamInvitationEmail(String toEmail, String ownerName, String invitationUrl);

    /**
     * Send a single outreach email.
     * In production with console provider, throws IllegalStateException (BLOCKED_EXTERNAL).
     * In development with console provider, logs to SLF4J only.
     *
     * @param toEmail        recipient email address
     * @param fromName       sender display name (may be overridden by provider config)
     * @param subject        email subject line
     * @param htmlBody       HTML body content
     * @param idempotencyKey unique key; implementations should skip if already sent
     */
    void sendOutreachEmail(String toEmail, String fromName, String subject,
                           String htmlBody, String idempotencyKey, String replyTo);

    /**
     * Returns the current outreach email provider status for display in the Settings UI.
     */
    OutreachProviderStatus getOutreachProviderStatus();

    enum OutreachProviderStatus {
        SMTP_READY,
        SENDGRID_READY,
        CONSOLE_ONLY,
        BLOCKED_EXTERNAL
    }
}
