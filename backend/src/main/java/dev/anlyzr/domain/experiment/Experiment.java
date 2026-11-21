package dev.anlyzr.domain.experiment;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "experiments")
public class Experiment {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(name = "hypothesis_id")
    private String hypothesisId;
    @Column(nullable = false)
    private String type;
    @Column(nullable = false)
    private String status = "draft";
    @Column(nullable = false, columnDefinition = "TEXT")
    private String hypothesis;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String method;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String audience;
    @Column(name = "expected_outcome", nullable = false, columnDefinition = "TEXT")
    private String expectedOutcome;
    @Column(name = "actual_outcome", columnDefinition = "TEXT")
    private String actualOutcome;
    @Column(name = "target_metric_label")
    private String targetMetricLabel;
    @Column(name = "target_metric_value")
    private String targetMetricValue;
    @Column(name = "threshold_operator")
    private String thresholdOperator;
    @Column(name = "threshold_value", precision = 19, scale = 4)
    private BigDecimal thresholdValue;
    @Column(name = "success_threshold", precision = 19, scale = 4)
    private BigDecimal successThreshold;
    @Column(name = "failure_threshold", precision = 19, scale = 4)
    private BigDecimal failureThreshold;
    @Column(name = "minimum_sample_size")
    private Integer minimumSampleSize;
    @Column(name = "metric_unit")
    private String metricUnit;
    @Column(name = "observed_sample_size")
    private Integer observedSampleSize;
    @Column(name = "actual_value", precision = 19, scale = 4)
    private BigDecimal actualValue;
    @Column(name = "result_outcome", nullable = false)
    private String resultOutcome = "pending";
    @Column
    private String decision;
    @Column(columnDefinition = "TEXT")
    private String rationale;
    @Column(name = "evidence_kind")
    private String evidenceKind;
    @Column(columnDefinition = "TEXT")
    private String interpretation;
    @Column(name = "start_date")
    private Instant startDate;
    @Column(name = "completed_at")
    private Instant completedAt;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "experiment_evidence_generated", joinColumns = @JoinColumn(name = "experiment_id"))
    @Column(name = "evidence_id")
    private List<String> evidenceGenerated = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getHypothesisId() { return hypothesisId; }
    public void setHypothesisId(String hypothesisId) { this.hypothesisId = hypothesisId; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getHypothesis() { return hypothesis; }
    public void setHypothesis(String hypothesis) { this.hypothesis = hypothesis; }
    public String getMethod() { return method; }
    public void setMethod(String method) { this.method = method; }
    public String getAudience() { return audience; }
    public void setAudience(String audience) { this.audience = audience; }
    public String getExpectedOutcome() { return expectedOutcome; }
    public void setExpectedOutcome(String expectedOutcome) { this.expectedOutcome = expectedOutcome; }
    public String getActualOutcome() { return actualOutcome; }
    public void setActualOutcome(String actualOutcome) { this.actualOutcome = actualOutcome; }
    public String getTargetMetricLabel() { return targetMetricLabel; }
    public void setTargetMetricLabel(String targetMetricLabel) { this.targetMetricLabel = targetMetricLabel; }
    public String getTargetMetricValue() { return targetMetricValue; }
    public void setTargetMetricValue(String targetMetricValue) { this.targetMetricValue = targetMetricValue; }
    public String getThresholdOperator() { return thresholdOperator; }
    public void setThresholdOperator(String thresholdOperator) { this.thresholdOperator = thresholdOperator; }
    public BigDecimal getThresholdValue() { return thresholdValue; }
    public void setThresholdValue(BigDecimal thresholdValue) { this.thresholdValue = thresholdValue; }
    public BigDecimal getSuccessThreshold() { return successThreshold; }
    public void setSuccessThreshold(BigDecimal successThreshold) { this.successThreshold = successThreshold; }
    public BigDecimal getFailureThreshold() { return failureThreshold; }
    public void setFailureThreshold(BigDecimal failureThreshold) { this.failureThreshold = failureThreshold; }
    public Integer getMinimumSampleSize() { return minimumSampleSize; }
    public void setMinimumSampleSize(Integer minimumSampleSize) { this.minimumSampleSize = minimumSampleSize; }
    public String getMetricUnit() { return metricUnit; }
    public void setMetricUnit(String metricUnit) { this.metricUnit = metricUnit; }
    public Integer getObservedSampleSize() { return observedSampleSize; }
    public void setObservedSampleSize(Integer observedSampleSize) { this.observedSampleSize = observedSampleSize; }
    public BigDecimal getActualValue() { return actualValue; }
    public void setActualValue(BigDecimal actualValue) { this.actualValue = actualValue; }
    public String getResultOutcome() { return resultOutcome; }
    public void setResultOutcome(String resultOutcome) { this.resultOutcome = resultOutcome; }
    public String getDecision() { return decision; }
    public void setDecision(String decision) { this.decision = decision; }
    public String getRationale() { return rationale; }
    public void setRationale(String rationale) { this.rationale = rationale; }
    public String getEvidenceKind() { return evidenceKind; }
    public void setEvidenceKind(String evidenceKind) { this.evidenceKind = evidenceKind; }
    public String getInterpretation() { return interpretation; }
    public void setInterpretation(String interpretation) { this.interpretation = interpretation; }
    public Instant getStartDate() { return startDate; }
    public void setStartDate(Instant startDate) { this.startDate = startDate; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public List<String> getEvidenceGenerated() { return evidenceGenerated; }
    public void setEvidenceGenerated(List<String> evidenceGenerated) { this.evidenceGenerated = evidenceGenerated; }
}
