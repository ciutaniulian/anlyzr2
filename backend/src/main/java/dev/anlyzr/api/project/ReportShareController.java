package dev.anlyzr.api.project;

import dev.anlyzr.security.AuthenticatedUser;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
public class ReportShareController {
    private final ReportShareService shares;

    public ReportShareController(ReportShareService shares) { this.shares = shares; }

    @PostMapping("/api/projects/{id}/report-share")
    public ResponseEntity<ReportShareService.CreatedShare> create(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable("id") String id) {
        return ResponseEntity.status(201).header("Cache-Control", "no-store")
                .body(shares.create(user.userId(), id));
    }

    @DeleteMapping("/api/projects/{id}/report-share")
    public ResponseEntity<Void> revoke(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable("id") String id) {
        shares.revoke(user.userId(), id);
        return ResponseEntity.noContent().header("Cache-Control", "no-store").build();
    }

    @GetMapping("/api/public/reports/{token}")
    public ResponseEntity<ReportShareService.PublicReport> read(@PathVariable("token") String token) {
        return ResponseEntity.ok().header("Cache-Control", "no-store")
                .header("Referrer-Policy", "no-referrer").body(shares.read(token));
    }
}
