package dev.anlyzr.api.customdomain;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class CustomDomainDtos {
    private CustomDomainDtos() {}

    public record CustomDomainDto(
            String id,
            String projectId,
            String landingPageId,
            String domain,
            String verificationStatus,
            String verificationToken,
            String cnameTarget,
            String createdAt,
            String verifiedAt,
            String lastCheckedAt,
            String errorMessage,
            boolean simulated
    ) {}

    public record CreateCustomDomainRequest(
            @NotBlank(message = "Domain is required") @Size(max = 255, message = "Domain must be 255 characters or fewer") String domain,
            @Size(max = 64, message = "Landing page ID must be 64 characters or fewer") String landingPageId
    ) {}

    public record VerifyDomainResponse(
            String id,
            String domain,
            String verificationStatus,
            String verifiedAt,
            boolean simulated,
            String message,
            String errorMessage
    ) {}

    public record CustomDomainViewReq(
            @Size(max = 255, message = "Domain must be 255 characters or fewer") String domain
    ) {}

    public record CustomDomainConversionReq(
            @Size(max = 255, message = "Domain must be 255 characters or fewer") String domain,
            @Size(max = 254, message = "Email must be 254 characters or fewer") String email,
            @Size(max = 255, message = "Name must be 255 characters or fewer") String name,
            @NotBlank(message = "Action is required") @Size(max = 200, message = "Action must be 200 characters or fewer") String action,
            @Size(max = 4000, message = "Notes must be 4000 characters or fewer") String notes
    ) {}
}
