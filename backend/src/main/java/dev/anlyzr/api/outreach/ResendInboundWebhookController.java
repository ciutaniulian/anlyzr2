package dev.anlyzr.api.outreach;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.config.EmailProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;

/** Resend email.received webhook: verify the raw payload, then fetch its plain text. */
@RestController
@RequestMapping("/api/webhooks/email")
public class ResendInboundWebhookController {
    private final EmailProperties config;
    private final InboundEmailWebhookController inbound;
    private final ObjectMapper json;
    private final HttpClient http;
    private final URI apiBase;

    @org.springframework.beans.factory.annotation.Autowired
    public ResendInboundWebhookController(EmailProperties config, InboundEmailWebhookController inbound, ObjectMapper json) {
        this(config, inbound, json, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build(), URI.create("https://api.resend.com"));
    }

    ResendInboundWebhookController(EmailProperties config, InboundEmailWebhookController inbound, ObjectMapper json,
                                  HttpClient http, URI apiBase) {
        this.config = config;
        this.inbound = inbound;
        this.json = json;
        this.http = http;
        this.apiBase = apiBase;
    }

    @PostMapping("/resend")
    public ResponseEntity<Void> receive(@RequestBody String raw,
            @RequestHeader(value = "svix-id", required = false) String id,
            @RequestHeader(value = "svix-timestamp", required = false) String timestamp,
            @RequestHeader(value = "svix-signature", required = false) String signature) throws Exception {
        String secret = config.getResendWebhookSecret();
        if (!config.isOutreachInboundWebhookEnabled() || secret == null || secret.isBlank() ||
                config.getResendApiKey() == null || config.getResendApiKey().isBlank())
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (!validSignature(raw, id, timestamp, signature, secret))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);

        JsonNode event = json.readTree(raw);
        String eventType = event.path("type").asText("");
        JsonNode data = event.path("data");
        if ("email.bounced".equals(eventType) || "email.complained".equals(eventType)) {
            String reason = "email.bounced".equals(eventType) ? "bounced" : "complained";
            String targetState = "email.bounced".equals(eventType) ? "bounced" : "not_interested";
            JsonNode toNode = data.path("to");
            if (toNode.isArray()) {
                for (JsonNode recipient : toNode) {
                    inbound.recordSuppression(recipient.asText(""), reason, "resend_webhook", targetState);
                }
            } else if (toNode.isTextual() && !toNode.asText().isBlank()) {
                inbound.recordSuppression(toNode.asText(), reason, "resend_webhook", targetState);
            }
            return ResponseEntity.ok().build();
        }
        if (!"email.received".equals(eventType)) return ResponseEntity.ok().build();
        String emailId = data.path("email_id").asText();
        if (!emailId.matches("[a-zA-Z0-9-]{1,100}"))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid email ID");
        String to = data.path("to").isArray() && !data.path("to").isEmpty() ? data.path("to").get(0).asText() : "";
        HttpRequest request = HttpRequest.newBuilder(apiBase.resolve("/emails/receiving/" + emailId))
                .timeout(Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + config.getResendApiKey().trim())
                .GET().build();
        HttpResponse<byte[]> response = http.send(request, HttpResponse.BodyHandlers.ofByteArray());
        if (response.statusCode() / 100 != 2 || response.body().length > 100_000)
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not retrieve received email");
        JsonNode email = json.readTree(response.body());
        String text = email.path("text").asText("");
        String html = email.path("html").asText("");
        String combinedLower = (text + " " + html.replaceAll("<[^>]+>", " ")).toLowerCase(java.util.Locale.ROOT);
        if (InboundEmailWebhookController.isUnsubscribeText(combinedLower)) {
            inbound.recordSuppression(data.path("from").asText(""), "unsubscribed", "resend_inbound", "not_interested");
        }
        inbound.ingest(data.path("from").asText(), to, emailId, text, html);
        return ResponseEntity.ok().build();
    }

    static boolean validSignature(String raw, String id, String timestamp, String signature, String secret) {
        if (raw == null || id == null || timestamp == null || signature == null || !secret.startsWith("whsec_")) return false;
        try {
            if (Math.abs(Instant.now().getEpochSecond() - Long.parseLong(timestamp)) > 300) return false;
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(Base64.getDecoder().decode(secret.substring(6)), "HmacSHA256"));
            byte[] expected = mac.doFinal((id + "." + timestamp + "." + raw).getBytes(StandardCharsets.UTF_8));
            for (String part : signature.split(" ")) {
                if (part.startsWith("v1,") && MessageDigest.isEqual(expected, Base64.getDecoder().decode(part.substring(3)))) return true;
            }
        } catch (Exception ignored) { return false; }
        return false;
    }
}
