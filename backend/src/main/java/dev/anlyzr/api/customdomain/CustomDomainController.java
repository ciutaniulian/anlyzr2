package dev.anlyzr.api.customdomain;

import dev.anlyzr.api.customdomain.CustomDomainDtos.*;
import dev.anlyzr.security.AuthenticatedUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/projects/{projectId}/domains")
public class CustomDomainController {

    private final CustomDomainService customDomainService;

    public CustomDomainController(CustomDomainService customDomainService) {
        this.customDomainService = customDomainService;
    }

    @PostMapping
    public ResponseEntity<CustomDomainDto> createDomain(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId,
            @Valid @RequestBody CreateCustomDomainRequest req
    ) {
        CustomDomainDto dto = customDomainService.createDomain(user.userId(), projectId, req);
        return ResponseEntity.status(HttpStatus.CREATED).body(dto);
    }

    @GetMapping
    public ResponseEntity<List<CustomDomainDto>> listDomains(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId
    ) {
        return ResponseEntity.ok(customDomainService.listDomains(user.userId(), projectId));
    }

    @GetMapping("/{domainId}")
    public ResponseEntity<CustomDomainDto> getDomain(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId,
            @PathVariable("domainId") String domainId
    ) {
        return ResponseEntity.ok(customDomainService.getDomain(user.userId(), projectId, domainId));
    }

    @DeleteMapping("/{domainId}")
    public ResponseEntity<Void> deleteDomain(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId,
            @PathVariable("domainId") String domainId
    ) {
        customDomainService.deleteDomain(user.userId(), projectId, domainId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{domainId}/verify")
    public ResponseEntity<VerifyDomainResponse> verifyDomain(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId,
            @PathVariable("domainId") String domainId
    ) {
        return ResponseEntity.ok(customDomainService.verifyDomain(user.userId(), projectId, domainId));
    }

    @PostMapping("/{domainId}/simulate-verify")
    public ResponseEntity<VerifyDomainResponse> simulateVerifyDomain(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("projectId") String projectId,
            @PathVariable("domainId") String domainId
    ) {
        return ResponseEntity.ok(customDomainService.simulateVerifyDomain(user.userId(), projectId, domainId));
    }
}
