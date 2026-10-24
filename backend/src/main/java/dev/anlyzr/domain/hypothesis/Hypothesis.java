package dev.anlyzr.domain.hypothesis;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "hypotheses")
public class Hypothesis {

    @Id
    private String id;

    @Column(name = "project_id", nullable = false)
    private String projectId;

    @Column(nullable = false)
    private String category;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String statement;

    @Column(name = "target_customer")
    private String targetCustomer;

    @Column(nullable = false)
    private String status = "untested";

    @Column(nullable = false)
    private int confidence = 0;

    @Column(name = "unresolved_question", columnDefinition = "TEXT")
    private String unresolvedQuestion;

    @Column(name = "changed_from_parent", columnDefinition = "TEXT")
    private String changedFromParent;

    @Column(name = "is_current", nullable = false)
    private boolean isCurrent = false;

    /** The single assumption that should receive the next validation action. */
    @Column(name = "is_riskiest", nullable = false)
    private boolean isRiskiest = false;

    @Column(name = "risk_rationale", columnDefinition = "TEXT")
    private String riskRationale;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() { updatedAt = Instant.now(); }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getStatement() { return statement; }
    public void setStatement(String statement) { this.statement = statement; }
    public String getTargetCustomer() { return targetCustomer; }
    public void setTargetCustomer(String targetCustomer) { this.targetCustomer = targetCustomer; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getConfidence() { return confidence; }
    public void setConfidence(int confidence) { this.confidence = confidence; }
    public String getUnresolvedQuestion() { return unresolvedQuestion; }
    public void setUnresolvedQuestion(String unresolvedQuestion) { this.unresolvedQuestion = unresolvedQuestion; }
    public String getChangedFromParent() { return changedFromParent; }
    public void setChangedFromParent(String changedFromParent) { this.changedFromParent = changedFromParent; }
    public boolean isCurrent() { return isCurrent; }
    public void setCurrent(boolean current) { isCurrent = current; }
    public boolean isRiskiest() { return isRiskiest; }
    public void setRiskiest(boolean riskiest) { isRiskiest = riskiest; }
    public String getRiskRationale() { return riskRationale; }
    public void setRiskRationale(String riskRationale) { this.riskRationale = riskRationale; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
