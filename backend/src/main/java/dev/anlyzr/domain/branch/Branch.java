package dev.anlyzr.domain.branch;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "branches")
public class Branch {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(name = "parent_branch_id")
    private String parentBranchId;
    @Column(name = "supporting_experiment_id")
    private String supportingExperimentId;
    @Column(name = "supporting_evidence_id")
    private String supportingEvidenceId;
    @Column(nullable = false)
    private String name;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;
    @Column(name = "changed_target_customer")
    private String changedTargetCustomer;
    @Column(name = "changed_value_prop", columnDefinition = "TEXT")
    private String changedValueProp;
    @Column(name = "unresolved_question", columnDefinition = "TEXT")
    private String unresolvedQuestion;
    @Column(name = "intended_experiment", columnDefinition = "TEXT")
    private String intendedExperiment;
    @Column(nullable = false)
    private String verdict = "research_more";
    @Column(nullable = false)
    private String status = "active";
    @Column(name = "pivot_type")
    private String pivotType;
    @Column(nullable = false)
    private int confidence = 0;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "branch_assumptions_changed", joinColumns = @JoinColumn(name = "branch_id"))
    @Column(name = "assumption")
    private List<String> assumptionsChanged = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getParentBranchId() { return parentBranchId; }
    public void setParentBranchId(String parentBranchId) { this.parentBranchId = parentBranchId; }
    public String getSupportingExperimentId() { return supportingExperimentId; }
    public void setSupportingExperimentId(String supportingExperimentId) { this.supportingExperimentId = supportingExperimentId; }
    public String getSupportingEvidenceId() { return supportingEvidenceId; }
    public void setSupportingEvidenceId(String supportingEvidenceId) { this.supportingEvidenceId = supportingEvidenceId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getChangedTargetCustomer() { return changedTargetCustomer; }
    public void setChangedTargetCustomer(String changedTargetCustomer) { this.changedTargetCustomer = changedTargetCustomer; }
    public String getChangedValueProp() { return changedValueProp; }
    public void setChangedValueProp(String changedValueProp) { this.changedValueProp = changedValueProp; }
    public String getUnresolvedQuestion() { return unresolvedQuestion; }
    public void setUnresolvedQuestion(String unresolvedQuestion) { this.unresolvedQuestion = unresolvedQuestion; }
    public String getIntendedExperiment() { return intendedExperiment; }
    public void setIntendedExperiment(String intendedExperiment) { this.intendedExperiment = intendedExperiment; }
    public String getVerdict() { return verdict; }
    public void setVerdict(String verdict) { this.verdict = verdict; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getPivotType() { return pivotType; }
    public void setPivotType(String pivotType) { this.pivotType = pivotType; }
    public int getConfidence() { return confidence; }
    public void setConfidence(int confidence) { this.confidence = confidence; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public List<String> getAssumptionsChanged() { return assumptionsChanged; }
    public void setAssumptionsChanged(List<String> assumptionsChanged) { this.assumptionsChanged = assumptionsChanged; }
}
