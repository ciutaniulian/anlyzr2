package dev.anlyzr.domain.customdomain;

public enum VerificationStatus {
    PENDING("pending"),
    PENDING_ACTIVATION("pending_activation"),
    VERIFIED("verified"),
    FAILED("failed"),
    SIMULATED("simulated");

    private final String value;

    VerificationStatus(String value) {
        this.value = value;
    }

    public String getValue() {
        return value;
    }

    public static VerificationStatus fromString(String text) {
        if (text == null) return PENDING;
        for (VerificationStatus status : VerificationStatus.values()) {
            if (status.value.equalsIgnoreCase(text.trim())) {
                return status;
            }
        }
        return PENDING;
    }
}
