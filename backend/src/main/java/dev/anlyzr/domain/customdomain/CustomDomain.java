package dev.anlyzr.domain.customdomain;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "custom_domains")
public class CustomDomain {

    @Id
    private String id;

    @Column(name = "project_id", nullable = false)
    private String projectId;

    @Column(name = "landing_page_id")
    private String landingPageId;

    @Column(nullable = false, unique = true)
    private String domain;

    @Column(name = "verification_status", nullable = false)
    private String verificationStatus = "pending";

    @Column(name = "verification_token", nullable = false)
    private String verificationToken;

    @Column(name = "cname_target", nullable = false)
    private String cnameTarget;

    @Column(name = "activation_certificate_arn")
    private String activationCertificateArn;

    @Column(name = "activation_listener_rule_arn")
    private String activationListenerRuleArn;

    @Column(name = "activation_https_verified_at")
    private Instant activationHttpsVerifiedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "last_checked_at")
    private Instant lastCheckedAt;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @PrePersist
    protected void onCreate() {
        if (id == null) {
            id = IdGenerator.newId();
        }
        if (createdAt == null) {
            createdAt = Instant.now();
        }
        if (cnameTarget == null || cnameTarget.isBlank()) {
            throw new IllegalStateException("Custom domain CNAME target must be configured");
        }
        if (verificationStatus == null || verificationStatus.isBlank()) {
            verificationStatus = "pending";
        }
        if (verificationToken == null || verificationToken.isBlank()) {
            verificationToken = "token_" + IdGenerator.newId();
        }
    }

    public CustomDomain() {}

    public CustomDomain(String projectId, String landingPageId, String domain) {
        this.projectId = projectId;
        this.landingPageId = landingPageId;
        this.domain = domain;
        this.verificationStatus = "pending";
    }

    // Getters and Setters
    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getProjectId() {
        return projectId;
    }

    public void setProjectId(String projectId) {
        this.projectId = projectId;
    }

    public String getLandingPageId() {
        return landingPageId;
    }

    public void setLandingPageId(String landingPageId) {
        this.landingPageId = landingPageId;
    }

    public String getDomain() {
        return domain;
    }

    public void setDomain(String domain) {
        this.domain = domain;
    }

    public String getVerificationStatus() {
        return verificationStatus;
    }

    public void setVerificationStatus(String verificationStatus) {
        this.verificationStatus = verificationStatus;
    }

    public String getVerificationToken() {
        return verificationToken;
    }

    public void setVerificationToken(String verificationToken) {
        this.verificationToken = verificationToken;
    }

    public String getCnameTarget() {
        return cnameTarget;
    }

    public void setCnameTarget(String cnameTarget) {
        this.cnameTarget = cnameTarget;
    }

    public String getActivationCertificateArn() { return activationCertificateArn; }
    public void setActivationCertificateArn(String activationCertificateArn) { this.activationCertificateArn = activationCertificateArn; }
    public String getActivationListenerRuleArn() { return activationListenerRuleArn; }
    public void setActivationListenerRuleArn(String activationListenerRuleArn) { this.activationListenerRuleArn = activationListenerRuleArn; }
    public Instant getActivationHttpsVerifiedAt() { return activationHttpsVerifiedAt; }
    public void setActivationHttpsVerifiedAt(Instant activationHttpsVerifiedAt) { this.activationHttpsVerifiedAt = activationHttpsVerifiedAt; }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }

    public Instant getLastCheckedAt() {
        return lastCheckedAt;
    }

    public void setLastCheckedAt(Instant lastCheckedAt) {
        this.lastCheckedAt = lastCheckedAt;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public void setErrorMessage(String errorMessage) {
        this.errorMessage = errorMessage;
    }

    public boolean isVerified() {
        return "verified".equalsIgnoreCase(this.verificationStatus)
                && activationCertificateArn != null && !activationCertificateArn.isBlank()
                && activationListenerRuleArn != null && !activationListenerRuleArn.isBlank()
                && activationHttpsVerifiedAt != null;
    }
}
