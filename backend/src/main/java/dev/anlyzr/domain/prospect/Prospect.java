package dev.anlyzr.domain.prospect;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "prospects")
public class Prospect {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private String company;
    @Column(length = 2000)
    private String website;
    @Column(name = "recipient_email", length = 255)
    private String recipientEmail;
    @Column
    private String industry;
    @Column
    private String location;
    @Column(name = "employee_count")
    private String employeeCount;
    @Column(name = "fit_score", nullable = false)
    private int fitScore = 0;
    @Column(name = "reason_for_fit", columnDefinition = "TEXT")
    private String reasonForFit;
    @Column(name = "probable_pain", columnDefinition = "TEXT")
    private String probablePain;
    @Column(name = "suggested_buyer")
    private String suggestedBuyer;
    @Column(nullable = false)
    private String state = "discovered";
    @Column(name = "verification_state", nullable = false)
    private String verificationState = "synthetic";
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = company; }
    public String getWebsite() { return website; }
    public void setWebsite(String website) { this.website = website; }
    public String getRecipientEmail() { return recipientEmail; }
    public void setRecipientEmail(String recipientEmail) { this.recipientEmail = recipientEmail; }
    public String getIndustry() { return industry; }
    public void setIndustry(String industry) { this.industry = industry; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getEmployeeCount() { return employeeCount; }
    public void setEmployeeCount(String employeeCount) { this.employeeCount = employeeCount; }
    public int getFitScore() { return fitScore; }
    public void setFitScore(int fitScore) { this.fitScore = fitScore; }
    public String getReasonForFit() { return reasonForFit; }
    public void setReasonForFit(String reasonForFit) { this.reasonForFit = reasonForFit; }
    public String getProbablePain() { return probablePain; }
    public void setProbablePain(String probablePain) { this.probablePain = probablePain; }
    public String getSuggestedBuyer() { return suggestedBuyer; }
    public void setSuggestedBuyer(String suggestedBuyer) { this.suggestedBuyer = suggestedBuyer; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public String getVerificationState() { return verificationState; }
    public void setVerificationState(String verificationState) { this.verificationState = verificationState; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
