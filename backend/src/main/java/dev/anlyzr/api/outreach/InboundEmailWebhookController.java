package dev.anlyzr.api.outreach;

import dev.anlyzr.api.project.ProjectDtos.ReplyReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.domain.outreach.EmailSuppression;
import dev.anlyzr.domain.outreach.EmailSuppressionRepository;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.reply.InboundReply;
import dev.anlyzr.domain.reply.InboundReplyRepository;
import jakarta.mail.internet.InternetAddress;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** SendGrid Inbound Parse endpoint. The configured secret is included in the webhook URL. */
@RestController
@RequestMapping("/api/webhooks/email")
public class InboundEmailWebhookController {
    private static final Pattern MESSAGE_ID = Pattern.compile("(?im)^message-id:\\s*(.+)$");
    private static final Pattern EMAIL_IN_TEXT = Pattern.compile("([a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,})");
    private final EmailProperties emailProperties;
    private final CampaignRepository campaigns;
    private final DeliveryLogRepository deliveries;
    private final OutreachMessageRepository messages;
    private final InboundReplyRepository inboundReplies;
    private final ProjectService projects;
    private final EmailSuppressionRepository suppressions;
    private final ProspectRepository prospects;

    public InboundEmailWebhookController(EmailProperties emailProperties, CampaignRepository campaigns,
            DeliveryLogRepository deliveries, OutreachMessageRepository messages,
            InboundReplyRepository inboundReplies, ProjectService projects) {
        this(emailProperties, campaigns, deliveries, messages, inboundReplies, projects, null, null);
    }

    @Autowired
    public InboundEmailWebhookController(EmailProperties emailProperties, CampaignRepository campaigns,
            DeliveryLogRepository deliveries, OutreachMessageRepository messages,
            InboundReplyRepository inboundReplies, ProjectService projects,
            @Autowired(required = false) EmailSuppressionRepository suppressions,
            @Autowired(required = false) ProspectRepository prospects) {
        this.emailProperties = emailProperties;
        this.campaigns = campaigns;
        this.deliveries = deliveries;
        this.messages = messages;
        this.inboundReplies = inboundReplies;
        this.projects = projects;
        this.suppressions = suppressions;
        this.prospects = prospects;
    }

    @PostMapping("/inbound")
    @Transactional
    public ResponseEntity<Void> handleInboundReply(@RequestParam(value = "key", required = false) String key,
            @RequestParam(value = "from", required = false) String from,
            @RequestParam(value = "to", required = false) String to,
            @RequestParam(value = "headers", required = false) String headers,
            @RequestParam(value = "text", required = false) String text,
            @RequestParam(value = "html", required = false) String html) throws Exception {
        String secret = emailProperties.getOutreachInboundWebhookSecret();
        if (!emailProperties.isOutreachInboundWebhookEnabled() || secret == null || secret.isBlank())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (key == null || !MessageDigest.isEqual(secret.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8)))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);

        var match = MESSAGE_ID.matcher(headers == null ? "" : headers);
        if (!match.find()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Message-ID required");
        ingest(from, to, match.group(1).trim(), text, html);
        return ResponseEntity.ok().build();
    }

    /** Shared ingestion path for SendGrid and Resend; caller verifies provider authenticity. */
    @Transactional
    public void ingest(String from, String to, String messageId, String text, String html) throws Exception {

        String replyDomain = emailProperties.getOutreachReplyDomain();
        String recipient = address(to);
        String sender = address(from);
        if (replyDomain == null || replyDomain.isBlank() || recipient == null || sender == null) return;
        String suffix = "@" + replyDomain.trim().toLowerCase(Locale.ROOT);
        if (!recipient.endsWith(suffix) || !recipient.startsWith("reply+")) return;
        String campaignId = recipient.substring(6, recipient.length() - suffix.length());
        var campaign = campaigns.findById(campaignId).orElse(null);
        if (campaign == null) return;

        DeliveryLog delivery = findDeliveredByEmail(campaignId, sender);

        String rawText = text != null && !text.isBlank() ? text : (html == null ? "" : html.replaceAll("<[^>]+>", " "));
        String rawLower = rawText.toLowerCase(Locale.ROOT);
        boolean isBounceOrComplaint = isBounceNotification(sender, rawLower);

        if (delivery == null && isBounceOrComplaint) {
            delivery = resolveBouncedDelivery(campaignId, rawLower);
            if (delivery != null) {
                recordSuppression(delivery.getToEmail(), "bounced", "inbound_bounce", "bounced");
                delivery.setStatus(DeliveryLog.Status.bounced);
                deliveries.save(delivery);
            }
            return;
        }
        if (delivery == null) return;
        var outreach = messages.findById(delivery.getOutreachMessageId()).orElse(null);
        if (outreach == null || !campaign.getProjectId().equals(outreach.getProjectId()) ||
                !campaignId.equals(outreach.getCampaignId())) return;

        if (messageId == null || messageId.isBlank() || messageId.length() > 500)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid Message-ID");
        String id = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest((campaignId + "|" + messageId).getBytes(StandardCharsets.UTF_8)));
        if (inboundReplies.existsById(id)) return;

        String body = rawText.split("(?m)^\\s*(?:On .+ wrote:|>+|From:|Sent:|-----Original Message-----)", 2)[0].trim();
        if (body.isBlank()) return;
        body = body.substring(0, Math.min(4000, body.length()));
        String lower = body.toLowerCase(Locale.ROOT);
        if (isBounceOrComplaint) {
            recordSuppression(sender, "bounced", "inbound_bounce", "bounced");
            delivery.setStatus(DeliveryLog.Status.bounced);
            deliveries.save(delivery);
            return;
        }
        if (lower.contains("automatic reply") || lower.contains("out of office"))
            return;

        if (isUnsubscribeText(lower)) {
            recordSuppression(sender, "unsubscribed", "inbound_reply", "not_interested");
        }

        String label = classify(lower);
        InboundReply receipt = new InboundReply();
        receipt.setId(id);
        receipt.setProjectId(campaign.getProjectId());
        receipt.setCampaignId(campaignId);
        inboundReplies.saveAndFlush(receipt);
        projects.recordInboundReply(campaign.getProjectId(), campaignId,
                new ReplyReq(label, body, outreach.getProspectId()));
    }

    /** Records an email suppression (bounced, complained, unsubscribed) and transitions matching prospects. */
    @Transactional
    public void recordSuppression(String rawEmail, String reason, String source, String targetProspectState) {
        String normalized = address(rawEmail);
        if (normalized == null) normalized = EmailSuppression.normalizeEmail(rawEmail);
        if (normalized == null || normalized.isBlank()) return;

        if (suppressions != null) {
            EmailSuppression existing = suppressions.findByEmail(normalized).orElse(null);
            if (existing == null) {
                suppressions.saveAndFlush(new EmailSuppression(normalized, reason, source));
            }
        }
        if (prospects != null && targetProspectState != null && !targetProspectState.isBlank()) {
            List<Prospect> matching = prospects.findByRecipientEmailIgnoreCase(normalized);
            if (matching != null) {
                for (Prospect p : matching) {
                    p.setState(targetProspectState);
                    prospects.save(p);
                }
            }
        }
    }

    static boolean isUnsubscribeText(String lowerBody) {
        if (lowerBody == null) return false;
        return lowerBody.contains("unsubscribe")
                || lowerBody.contains("remove me")
                || lowerBody.contains("opt out")
                || lowerBody.contains("opt-out")
                || lowerBody.contains("stop emailing")
                || lowerBody.contains("do not contact")
                || lowerBody.contains("don't contact");
    }

    static boolean isBounceNotification(String sender, String lowerBody) {
        String s = sender == null ? "" : sender.toLowerCase(Locale.ROOT);
        String b = lowerBody == null ? "" : lowerBody;
        return s.startsWith("mailer-daemon@")
                || s.startsWith("postmaster@")
                || b.contains("delivery status notification")
                || b.contains("delivery failure")
                || b.contains("undeliverable")
                || b.contains("address not found")
                || b.contains("mailbox unavailable")
                || b.contains("550 5.1.1");
    }

    private DeliveryLog findDeliveredByEmail(String campaignId, String targetEmail) {
        if (targetEmail == null || targetEmail.isBlank()) return null;
        List<DeliveryLog> matched = deliveries.findDeliveredByCampaignIdAndToEmailIgnoreCase(
                campaignId, targetEmail, PageRequest.of(0, 1));
        if (matched != null && !matched.isEmpty()) {
            return matched.get(0);
        }
        List<DeliveryLog> fallback = deliveries.findByCampaignIdOrderByCreatedAtDesc(campaignId);
        if (fallback == null || fallback.isEmpty()) {
            return null;
        }
        return fallback.stream()
                .filter(d -> d.getStatus() != DeliveryLog.Status.queued && d.getStatus() != DeliveryLog.Status.failed)
                .filter(d -> targetEmail.equalsIgnoreCase(d.getToEmail()))
                .findFirst()
                .orElse(null);
    }

    private DeliveryLog resolveBouncedDelivery(String campaignId, String rawLower) {
        Matcher matcher = EMAIL_IN_TEXT.matcher(rawLower);
        while (matcher.find()) {
            String candidate = matcher.group(1);
            DeliveryLog d = findDeliveredByEmail(campaignId, candidate);
            if (d != null) {
                return d;
            }
        }
        return null;
    }

    private static String address(String value) {
        if (value == null) return null;
        try { return new InternetAddress(value, true).getAddress().toLowerCase(Locale.ROOT); }
        catch (Exception ignored) { return null; }
    }

    static String classify(String body) {
        if (body.contains("not interested") || isUnsubscribeText(body)) return "negative";
        if (body.contains("wrong person") || body.contains("not the right person")) return "wrong_person";
        if (body.contains("too expensive") || body.contains("price") || body.contains("budget") || body.contains("cost")) return "price_concern";
        if (body.contains("schedule") || body.contains("book a call") || body.contains("calendar")) return "interview_accepted";
        if (body.contains("pilot") || body.contains("trial") || body.contains("demo")) return "pilot_interest";
        if (body.contains("later") || body.contains("next quarter") || body.contains("not now")) return "timing_concern";
        if (body.contains("interested") || body.contains("sounds good") || body.contains("happy to")) return "positive";
        return "objection";
    }
}
