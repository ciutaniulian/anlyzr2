package dev.anlyzr.api.swot;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@Validated
@RequestMapping("/api/projects/{projectId}/swot")
public class SwotController {
    private final SwotService service;
    public SwotController(SwotService service) { this.service = service; }

    @GetMapping
    public List<SwotService.Entry> list(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId) {
        return service.list(user.userId(), projectId);
    }

    @PostMapping
    @ResponseStatus(org.springframework.http.HttpStatus.CREATED)
    public List<SwotService.Entry> create(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
                                          @Valid @RequestBody SwotService.Draft draft) {
        return service.create(user.userId(), projectId, draft);
    }

    @PutMapping("/{entryId}")
    public List<SwotService.Entry> update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
            @PathVariable String entryId, @RequestParam @Min(0) long version, @Valid @RequestBody SwotService.Draft draft) {
        return service.update(user.userId(), projectId, entryId, version, draft);
    }

    @DeleteMapping("/{entryId}")
    public List<SwotService.Entry> delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String projectId,
            @PathVariable String entryId, @RequestParam @Min(0) long version) {
        return service.delete(user.userId(), projectId, entryId, version);
    }
}
