package dev.anlyzr.api.customdomain;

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
            String domain,
            String landingPageId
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

    public record CustomDomainConversionReq(
            String domain,
            String email,
            String name,
            String action,
            String notes
    ) {}
}
