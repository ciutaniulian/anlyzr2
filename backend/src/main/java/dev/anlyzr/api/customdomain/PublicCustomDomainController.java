package dev.anlyzr.api.customdomain;

import dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainConversionReq;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainViewReq;
import dev.anlyzr.api.project.ProjectDtos.PublicValidationPageDto;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/public/custom-domain")
public class PublicCustomDomainController {

    private final CustomDomainService customDomainService;

    public PublicCustomDomainController(CustomDomainService customDomainService) {
        this.customDomainService = customDomainService;
    }

    @GetMapping("/resolve")
    public ResponseEntity<PublicValidationPageDto> resolveCustomDomain(
            @RequestHeader(value = "Host", required = false) String hostHeader,
            @RequestParam(value = "domain", required = false) String domainParam
    ) {
        String effectiveHost = (domainParam != null && !domainParam.isBlank()) ? domainParam : hostHeader;
        PublicValidationPageDto dto = customDomainService.resolveLandingPageByHost(effectiveHost);
        return ResponseEntity.ok(dto);
    }

    @PostMapping("/view")
    public ResponseEntity<Map<String, Boolean>> recordPageView(
            @RequestHeader(value = "Host", required = false) String hostHeader,
            @RequestParam(value = "domain", required = false) String domainParam,
            @Valid @RequestBody(required = false) CustomDomainViewReq body
    ) {
        String effectiveHost = hostHeader;
        if (domainParam != null && !domainParam.isBlank()) {
            effectiveHost = domainParam;
        } else if (body != null && body.domain() != null && !body.domain().isBlank()) {
            effectiveHost = body.domain();
        }
        customDomainService.recordPageView(effectiveHost);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/conversion")
    public ResponseEntity<Map<String, Boolean>> recordConversion(
            @RequestHeader(value = "Host", required = false) String hostHeader,
            @Valid @RequestBody CustomDomainConversionReq req
    ) {
        String effectiveHost = hostHeader;
        if ((effectiveHost == null || effectiveHost.isBlank() || customDomainService.isSystemHost(effectiveHost))
                && req.domain() != null && !req.domain().isBlank()) {
            effectiveHost = req.domain();
        }
        customDomainService.recordConversion(effectiveHost, req);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/cta")
    public ResponseEntity<Map<String, Boolean>> submitPublicCta(
            @RequestHeader(value = "Host", required = false) String hostHeader,
            @Valid @RequestBody CustomDomainConversionReq req
    ) {
        return recordConversion(hostHeader, req);
    }
}

@RestController
@RequestMapping("/api/public")
class PublicCtaController {
    private final PublicCustomDomainController delegate;

    public PublicCtaController(PublicCustomDomainController delegate) {
        this.delegate = delegate;
    }

    @PostMapping("/cta")
    public ResponseEntity<Map<String, Boolean>> submitPublicCta(
            @RequestHeader(value = "Host", required = false) String hostHeader,
            @Valid @RequestBody CustomDomainConversionReq req
    ) {
        return delegate.recordConversion(hostHeader, req);
    }
}

