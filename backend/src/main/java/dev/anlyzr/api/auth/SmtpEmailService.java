package dev.anlyzr.api.auth;

import dev.anlyzr.config.EmailProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.Properties;
import java.util.Map;
import java.util.List;

/**
 * Production-grade email service supporting authenticated STARTTLS SMTP,
 * SendGrid v3 REST API, and explicit non-production console dispatch.
 */
@Service
public class SmtpEmailService implements EmailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpEmailService.class);

    private final EmailProperties emailProperties;
    private final Environment environment;
    private final HttpClient httpClient;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final URI sendgridEndpoint;

    @org.springframework.beans.factory.annotation.Autowired
    public SmtpEmailService(EmailProperties emailProperties, Environment environment) {
        this(emailProperties, environment, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build(),
                URI.create("https://api.sendgrid.com/v3/mail/send"));
    }

    SmtpEmailService(EmailProperties emailProperties, Environment environment, HttpClient httpClient, URI sendgridEndpoint) {
        this.emailProperties = emailProperties;
        this.environment = environment;
        this.httpClient = httpClient;
        this.sendgridEndpoint = sendgridEndpoint;
    }

    @Override
    public void sendPasswordResetEmail(String toEmail, String resetToken, String resetUrl) {
        requireEmailFlowsEnabled();
        boolean isProd = isProductionProfile();
        String provider = emailProperties.getProvider();
        requireSupportedProvider(provider, isProd);

        if (isProd) {
            if ("smtp".equalsIgnoreCase(provider)) {
                if (emailProperties.getHost() == null || emailProperties.getHost().isBlank() ||
                    emailProperties.getUsername() == null || emailProperties.getUsername().isBlank() ||
                    emailProperties.getPassword() == null || emailProperties.getPassword().isBlank()) {
                    throw new IllegalStateException("SMTP host and credentials must be configured for production email delivery.");
                }
            }
            if ("sendgrid".equalsIgnoreCase(provider)) {
                if (emailProperties.getSendgridApiKey() == null || emailProperties.getSendgridApiKey().isBlank()) {
                    throw new IllegalStateException("SendGrid API key must be configured for production email delivery.");
                }
            }
        }

        if ("sendgrid".equalsIgnoreCase(provider)) {
            sendViaSendGrid(toEmail, resetUrl, isProd);
        } else if ("smtp".equalsIgnoreCase(provider)) {
            sendViaSmtp(toEmail, resetUrl, isProd);
        } else {
            // Explicit non-production console adapter
            log.info("[EmailService:Console] Password reset delivery simulated; no message was sent.");
        }
    }

    @Override
    public void sendTeamInvitationEmail(String toEmail, String ownerName, String invitationUrl) {
        requireEmailFlowsEnabled();
        String provider = emailProperties.getProvider();
        requireSupportedProvider(provider, isProductionProfile());
        if (!isProductionProfile() && "console".equalsIgnoreCase(provider)) {
            log.info("[EmailService:Console] Team invitation delivery simulated; no message was sent.");
            return;
        }
        String safeOwner = ownerName == null ? "A teammate" : ownerName
                .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;");
        String body = "<p>" + safeOwner + " invited you to an Anlyzr Team workspace.</p>"
                + "<p><a href=\"" + org.springframework.web.util.HtmlUtils.htmlEscape(invitationUrl) + "\">Accept invitation</a></p>"
                + "<p>This link expires in seven days. Sign in with the invited email address to accept.</p>";
        sendOutreachEmail(toEmail, emailProperties.getFromName(), "Join an Anlyzr Team workspace",
                body, "team-invite:" + Integer.toHexString(invitationUrl.hashCode()), null);
    }

    private void sendViaSmtp(String toEmail, String resetUrl, boolean isProd) {
        if (emailProperties.getHost() == null || emailProperties.getHost().isBlank()) {
            throw new IllegalStateException("SMTP host must be configured for email delivery.");
        }

        try {
            JavaMailSenderImpl sender = newSmtpSender();
            sender.setHost(emailProperties.getHost());
            sender.setPort(emailProperties.getPort() > 0 ? emailProperties.getPort() : 587);

            boolean hasAuth = emailProperties.getUsername() != null && !emailProperties.getUsername().isBlank();
            if (hasAuth) {
                sender.setUsername(emailProperties.getUsername().trim());
                sender.setPassword(emailProperties.getPassword() != null ? emailProperties.getPassword().trim() : "");
            }

            Properties props = sender.getJavaMailProperties();
            props.put("mail.transport.protocol", "smtp");
            props.put("mail.smtp.auth", Boolean.toString(hasAuth));
            props.put("mail.smtp.starttls.enable", "true");
            props.put("mail.smtp.starttls.required", "true");
            props.put("mail.smtp.connectiontimeout", "10000");
            props.put("mail.smtp.timeout", "10000");

            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(emailProperties.getFromAddress(), emailProperties.getFromName());
            helper.setTo(toEmail);
            helper.setSubject("Reset your Anlyzr password");
            helper.setText(passwordResetHtml(resetUrl), true);
            disableSendgridSmtpTracking(message);

            sender.send(message);
            log.info("Successfully dispatched password reset email to {} via SMTP {}:{}", toEmail, sender.getHost(), sender.getPort());
        } catch (Exception e) {
            throw transportFailure("SMTP_EMAIL_DISPATCH_FAILED", e);
        }
    }

    private void sendViaSendGrid(String toEmail, String resetUrl, boolean isProd) {
        String apiKey = emailProperties.getSendgridApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("SendGrid API key must be configured for email delivery.");
        }

        try {
            String jsonPayload = objectMapper.writeValueAsString(Map.of(
                    "personalizations", List.of(Map.of("to", List.of(Map.of("email", toEmail)))),
                    "from", Map.of("email", emailProperties.getFromAddress(), "name", emailProperties.getFromName()),
                    "subject", "Reset your Anlyzr password",
                    "content", List.of(Map.of("type", "text/html", "value", passwordResetHtml(resetUrl))),
                    "tracking_settings", disabledSendgridTracking()));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(sendgridEndpoint)
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .timeout(Duration.ofSeconds(15))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("Successfully sent password reset email to {} via SendGrid", toEmail);
            } else {
                // Sanitize response: do not leak authorization tokens or internal payload
                log.error("Failed to send email via SendGrid. HTTP Status: {}", response.statusCode());
                throw new RuntimeException("SENDGRID_HTTP_" + response.statusCode());
            }
        } catch (Exception e) {
            throw transportFailure("SENDGRID_EMAIL_DISPATCH_FAILED", e);
        }
    }

    // =====================================================================
    // Outreach Campaign Email Dispatch
    // =====================================================================

    @Override
    public void sendOutreachEmail(String toEmail, String fromName, String subject,
                                  String htmlBody, String idempotencyKey, String replyTo) {
        boolean isProd = isProductionProfile();
        String provider = emailProperties.getProvider();
        requireSupportedProvider(provider, isProd);

        if ("sendgrid".equalsIgnoreCase(provider)) {
            sendOutreachViaSendGrid(toEmail, subject, htmlBody, replyTo, isProd);
        } else if ("smtp".equalsIgnoreCase(provider)) {
            sendOutreachViaSmtp(toEmail, subject, htmlBody, replyTo, isProd);
        } else {
            // Console / development fallback — safe and explicit
            log.info("[OutreachDispatch:Console] idempotencyKey={} to={} subject=\"{}\"",
                     idempotencyKey, toEmail, subject);
        }
    }

    @Override
    public OutreachProviderStatus getOutreachProviderStatus() {
        boolean isProd = isProductionProfile();
        String provider = emailProperties.getProvider();

        if ("sendgrid".equalsIgnoreCase(provider)) {
            String key = emailProperties.getSendgridApiKey();
            if (key != null && !key.isBlank()) return OutreachProviderStatus.SENDGRID_READY;
            return OutreachProviderStatus.BLOCKED_EXTERNAL;
        }
        if ("smtp".equalsIgnoreCase(provider)) {
            String host = emailProperties.getHost();
            if (host != null && !host.isBlank() && (!isProd ||
                    emailProperties.getUsername() != null && !emailProperties.getUsername().isBlank() &&
                    emailProperties.getPassword() != null && !emailProperties.getPassword().isBlank())) {
                return OutreachProviderStatus.SMTP_READY;
            }
            return OutreachProviderStatus.BLOCKED_EXTERNAL;
        }
        return !isProd && "console".equalsIgnoreCase(provider)
                ? OutreachProviderStatus.CONSOLE_ONLY : OutreachProviderStatus.BLOCKED_EXTERNAL;
    }

    private void sendOutreachViaSmtp(String toEmail, String subject, String htmlBody, String replyTo, boolean isProd) {
        if (emailProperties.getHost() == null || emailProperties.getHost().isBlank()) {
            throw new IllegalStateException("SMTP host must be configured for outreach delivery.");
        }
        if (isProd && (emailProperties.getUsername() == null || emailProperties.getUsername().isBlank() ||
                emailProperties.getPassword() == null || emailProperties.getPassword().isBlank())) {
            throw new IllegalStateException("SMTP credentials must be configured for production outreach delivery.");
        }
        try {
            JavaMailSenderImpl sender = newSmtpSender();
            sender.setHost(emailProperties.getHost());
            sender.setPort(emailProperties.getPort() > 0 ? emailProperties.getPort() : 587);

            boolean hasAuth = emailProperties.getUsername() != null && !emailProperties.getUsername().isBlank();
            if (hasAuth) {
                sender.setUsername(emailProperties.getUsername().trim());
                sender.setPassword(emailProperties.getPassword() != null ? emailProperties.getPassword().trim() : "");
            }

            Properties props = sender.getJavaMailProperties();
            props.put("mail.transport.protocol", "smtp");
            props.put("mail.smtp.auth", Boolean.toString(hasAuth));
            props.put("mail.smtp.starttls.enable", "true");
            props.put("mail.smtp.starttls.required", "true");
            props.put("mail.smtp.connectiontimeout", "10000");
            props.put("mail.smtp.timeout", "10000");

            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(emailProperties.getFromAddress(), emailProperties.getFromName());
            helper.setTo(toEmail);
            if (replyTo != null) helper.setReplyTo(replyTo);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            disableSendgridSmtpTracking(message);

            sender.send(message);
            log.info("[OutreachDispatch:SMTP] Delivered to {} via {}:{}", toEmail,
                     sender.getHost(), sender.getPort());
        } catch (Exception e) {
            throw transportFailure("SMTP_OUTREACH_DISPATCH_FAILED", e);
        }
    }

    private void sendOutreachViaSendGrid(String toEmail, String subject, String htmlBody, String replyTo, boolean isProd) {
        String apiKey = emailProperties.getSendgridApiKey();
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("SendGrid API key must be configured for outreach delivery.");
        }
        try {
            var payload = new java.util.LinkedHashMap<String, Object>();
            payload.put("personalizations", List.of(Map.of("to", List.of(Map.of("email", toEmail)))));
            payload.put("from", Map.of("email", emailProperties.getFromAddress(), "name", emailProperties.getFromName()));
            payload.put("subject", subject);
            payload.put("content", List.of(Map.of("type", "text/html", "value", htmlBody)));
            payload.put("tracking_settings", disabledSendgridTracking());
            if (replyTo != null) payload.put("reply_to", Map.of("email", replyTo));
            String jsonPayload = objectMapper.writeValueAsString(payload);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(sendgridEndpoint)
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .timeout(Duration.ofSeconds(15))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                log.info("[OutreachDispatch:SendGrid] Delivered to {}", toEmail);
            } else {
                log.error("[OutreachDispatch:SendGrid] HTTP {} for {}", response.statusCode(), toEmail);
                throw new RuntimeException("SENDGRID_HTTP_" + response.statusCode());
            }
        } catch (Exception e) {
            throw transportFailure("SENDGRID_OUTREACH_DISPATCH_FAILED", e);
        }
    }

    private Map<String,Object> disabledSendgridTracking() {
        return Map.of("click_tracking", Map.of("enable", false, "enable_text", false),
                "open_tracking", Map.of("enable", false), "ganalytics", Map.of("enable", false));
    }

    JavaMailSenderImpl newSmtpSender() { return new JavaMailSenderImpl(); }

    private void disableSendgridSmtpTracking(MimeMessage message) throws Exception {
        String host = emailProperties.getHost();
        if (host != null && "smtp.sendgrid.net".equalsIgnoreCase(host.trim())) {
            message.setHeader("X-SMTPAPI", objectMapper.writeValueAsString(Map.of("filters", Map.of(
                    "clicktrack", Map.of("settings", Map.of("enable", 0, "enable_text", false)),
                    "opentrack", Map.of("settings", Map.of("enable", 0)),
                    "ganalytics", Map.of("settings", Map.of("enable", 0))))));
        }
    }

    private String passwordResetHtml(String resetUrl) {
        return "<p>You requested a password reset for your Anlyzr account.</p><p><a href=\""
                + org.springframework.web.util.HtmlUtils.htmlEscape(resetUrl)
                + "\">Click here to reset your password</a></p>"
                + "<p>This link will expire in 15 minutes. If you did not request this, please ignore this email.</p>";
    }

    private void requireSupportedProvider(String provider, boolean production) {
        if ("smtp".equalsIgnoreCase(provider) || "sendgrid".equalsIgnoreCase(provider)
                || !production && "console".equalsIgnoreCase(provider)) return;
        throw new IllegalStateException("BLOCKED_EXTERNAL: Configure EMAIL_PROVIDER=smtp or EMAIL_PROVIDER=sendgrid.");
    }

    private RuntimeException transportFailure(String code, Exception cause) {
        if (cause instanceof InterruptedException) Thread.currentThread().interrupt();
        log.error("Email transport failed: code={} type={}", code, cause.getClass().getSimpleName());
        return new RuntimeException(code, cause);
    }

    private void requireEmailFlowsEnabled() {
        if (!environment.getProperty("anlyzr.auth.email-flows-enabled", Boolean.class, true)) {
            throw new IllegalStateException("Email recovery and invitation delivery are disabled for this deployment.");
        }
    }

    private boolean isProductionProfile() {
        if (environment == null) return false;
        return Arrays.stream(environment.getActiveProfiles())
                .anyMatch(p -> "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p) || "aws-test".equalsIgnoreCase(p));
    }
}
