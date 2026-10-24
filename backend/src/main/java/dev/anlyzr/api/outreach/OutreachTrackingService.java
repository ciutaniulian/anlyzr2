package dev.anlyzr.api.outreach;

import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.outreach.DeliveryLog;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class OutreachTrackingService {
    private static final Pattern URL = Pattern.compile("https?://[^\\s<>\"']+", Pattern.CASE_INSENSITIVE);
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final TeamAccessService access;
    private final EmailProperties email;
    private final String baseUrl;

    public OutreachTrackingService(JdbcTemplate jdbc, TeamAccessService access, EmailProperties email,
            @Value("${OUTREACH_TRACKING_BASE_URL:${APP_BASE_URL:http://localhost:5173}}") String baseUrl) {
        this.jdbc = jdbc;
        this.access = access;
        this.email = email;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    @Transactional(readOnly = true)
    public Settings settings(String actor, String project, String campaign) {
        requireCampaign(actor, project, campaign);
        return new Settings(enabled(campaign), email.isOutreachTrackingEnabled());
    }

    @Transactional
    public Settings configure(String actor, String project, String campaign, boolean enabled) {
        requireCampaign(actor, project, campaign);
        access.requireProject(actor, project, TeamPermission.PROJECT_WRITE);
        // Serialize configuration with preparation and event recording across replicas.
        jdbc.queryForList("SELECT id FROM campaigns WHERE id = ? FOR UPDATE", campaign);
        if (enabled && !email.isOutreachTrackingEnabled())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email tracking is not configured on this server");
        if (enabled && !validBaseUrl())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "A public tracking base URL without a query or fragment is required");
        if (jdbc.update("UPDATE outreach_tracking_preferences SET enabled = ? WHERE campaign_id = ?", enabled, campaign) == 0)
            jdbc.update("INSERT INTO outreach_tracking_preferences(campaign_id, enabled) VALUES (?, ?)", campaign, enabled);
        return new Settings(enabled, email.isOutreachTrackingEnabled());
    }

    private void requireCampaign(String actor, String project, String campaign) {
        access.requireProject(actor, project);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM campaigns WHERE id = ? AND project_id = ?", Integer.class, campaign, project) != 1)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found");
    }

    private boolean enabled(String campaign) {
        return email.isOutreachTrackingEnabled() && jdbc.queryForList(
                "SELECT enabled FROM outreach_tracking_preferences WHERE campaign_id = ?", Boolean.class, campaign)
                .stream().anyMatch(Boolean.TRUE::equals);
    }

    /** Uses the approved plaintext snapshot; saved destinations can never be changed by the public request. */
    @Transactional
    public String render(DeliveryLog delivery) {
        jdbc.queryForList("SELECT id FROM campaigns WHERE id = ? FOR UPDATE", delivery.getCampaignId());
        boolean track = enabled(delivery.getCampaignId());
        Map<String, String> links = new LinkedHashMap<>();
        if (track) {
            if (!validBaseUrl()) throw new IllegalStateException("Invalid outreach tracking base URL");
            var matcher = URL.matcher(delivery.getApprovedBody());
            while (matcher.find() && links.size() < 20) {
                String destination = matcher.group().replaceAll("[.,;!?]+$", "");
                if (validDestination(destination)) links.putIfAbsent(destination, token(delivery.getId(), "click", destination));
            }
        }
        var matcher = URL.matcher(delivery.getApprovedBody());
        StringBuilder body = new StringBuilder();
        int end = 0;
        while (matcher.find()) {
            body.append(escape(delivery.getApprovedBody().substring(end, matcher.start())));
            String destination = matcher.group().replaceAll("[.,;!?]+$", "");
            if (validDestination(destination)) {
                String target = links.containsKey(destination) ? baseUrl + "/api/public/outreach/click/" + links.get(destination) : destination;
                body.append("<a href=\"").append(escape(target)).append("\" rel=\"noreferrer\">")
                        .append(escape(destination)).append("</a>")
                        .append(escape(matcher.group().substring(destination.length())));
            } else body.append(escape(matcher.group()));
            end = matcher.end();
        }
        body.append(escape(delivery.getApprovedBody().substring(end)));
        String pixel = track ? "<img src=\"" + escape(baseUrl) + "/api/public/outreach/open/" + token(delivery.getId(), "open", "")
                + "\" width=\"1\" height=\"1\" alt=\"\"/>" : "";
        return "<html><body style=\"font-family:sans-serif;line-height:1.6;color:#1a1a1a;\"><p>"
                + body.toString().replace("\n", "<br/>") + "</p>" + pixel + "</body></html>";
    }

    private String token(String delivery, String kind, String destination) {
        var existing = jdbc.queryForList("SELECT token FROM outreach_tracking_tokens WHERE delivery_id = ? AND kind = ? AND destination = ?",
                String.class, delivery, kind, destination);
        if (!existing.isEmpty()) return existing.getFirst();
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        jdbc.update("INSERT INTO outreach_tracking_tokens(token, delivery_id, kind, destination, expires_at) VALUES (?, ?, ?, ?, ?)",
                token, delivery, kind, destination, Timestamp.from(Instant.now().plus(90, ChronoUnit.DAYS)));
        return token;
    }

    @Transactional
    public String observe(String token, String kind) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}")) throw missing();
        var rows = jdbc.queryForList("SELECT t.destination, d.campaign_id, d.id FROM outreach_tracking_tokens t JOIN outreach_delivery_log d ON d.id = t.delivery_id WHERE t.token = ? AND t.kind = ?", token, kind);
        if (rows.isEmpty()) throw missing();
        var row = rows.getFirst();
        String campaign = (String) row.get("campaign_id");
        jdbc.queryForList("SELECT id FROM campaigns WHERE id = ? FOR UPDATE", campaign);
        if (enabled(campaign)) {
            int recorded = jdbc.update("UPDATE outreach_tracking_tokens SET first_observed_at = ? WHERE token = ? AND first_observed_at IS NULL AND expires_at > ? AND EXISTS (SELECT 1 FROM outreach_delivery_log d WHERE d.id = outreach_tracking_tokens.delivery_id AND d.status IN ('sending', 'sent', 'opened', 'clicked'))",
                    Timestamp.from(Instant.now()), token, Timestamp.from(Instant.now()));
            if (recorded == 1) jdbc.update("UPDATE outreach_delivery_log SET " + ("open".equals(kind) ? "open_count = open_count + 1" : "click_count = click_count + 1") + " WHERE id = ?", row.get("id"));
        }
        String destination = (String) row.get("destination");
        if ("click".equals(kind) && !validDestination(destination)) throw missing();
        return destination;
    }

    static boolean validDestination(String destination) {
        if (destination == null || destination.length() > 2048 || destination.contains("\\")) return false;
        try {
            URI uri = URI.create(destination);
            return ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                    && uri.getHost() != null && uri.getUserInfo() == null && destination.chars().noneMatch(c -> c <= 32 || c == 127);
        } catch (IllegalArgumentException ignored) { return false; }
    }

    private boolean validBaseUrl() {
        if (!validDestination(baseUrl)) return false;
        URI uri = URI.create(baseUrl);
        return uri.getQuery() == null && uri.getFragment() == null;
    }

    private static String escape(String value) {
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    private static ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND, "Tracking link not found"); }
    public record Settings(boolean enabled, boolean available) {}
}
