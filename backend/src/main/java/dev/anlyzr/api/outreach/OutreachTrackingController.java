package dev.anlyzr.api.outreach;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.Base64;

@RestController
public class OutreachTrackingController {
    private static final byte[] PIXEL = Base64.getDecoder().decode("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7");
    private final OutreachTrackingService tracking;
    public OutreachTrackingController(OutreachTrackingService tracking) { this.tracking = tracking; }

    @GetMapping("/api/projects/{project}/campaigns/{campaign}/tracking")
    public OutreachTrackingService.Settings settings(@AuthenticationPrincipal AuthenticatedUser actor,
            @PathVariable String project, @PathVariable String campaign) {
        return tracking.settings(actor.userId(), project, campaign);
    }

    @PutMapping("/api/projects/{project}/campaigns/{campaign}/tracking")
    public OutreachTrackingService.Settings configure(@AuthenticationPrincipal AuthenticatedUser actor,
            @PathVariable String project, @PathVariable String campaign, @Valid @RequestBody Preference request) {
        return tracking.configure(actor.userId(), project, campaign, request.enabled());
    }

    @GetMapping("/api/public/outreach/open/{token}")
    public ResponseEntity<byte[]> open(@PathVariable String token) {
        tracking.observe(token, "open");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer")
                .contentType(MediaType.IMAGE_GIF).body(PIXEL);
    }

    @GetMapping("/api/public/outreach/click/{token}")
    public ResponseEntity<Void> click(@PathVariable String token) {
        return ResponseEntity.status(302).location(URI.create(tracking.observe(token, "click")))
                .cacheControl(CacheControl.noStore()).header("Referrer-Policy", "no-referrer").build();
    }
    public record Preference(@NotNull Boolean enabled) {}
}
