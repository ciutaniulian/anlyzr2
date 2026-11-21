package dev.anlyzr.domain.evidence;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "evidence")
public class Evidence {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(name = "claim_id")
    private String claimId;
    @Column(name = "source_id")
    private String sourceId;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String summary;
    @Column(nullable = false)
    private String status = "unverified";
    @Column(nullable = false)
    private String strength = "medium";
    @Column(nullable = false)
    private String dimension;
    @Column(name = "evidence_kind", nullable = false)
    private String evidenceKind = "manual_observation";
    @Column(name = "captured_at", nullable = false, updatable = false)
    private Instant capturedAt;

    @Transient
    private String provenance;
    @Transient
    private Integer sentimentScore;
    @Transient
    private java.util.List<String> objectionTags;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (capturedAt == null) capturedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getClaimId() { return claimId; }
    public void setClaimId(String claimId) { this.claimId = claimId; }
    public String getSourceId() { return sourceId; }
    public void setSourceId(String sourceId) { this.sourceId = sourceId; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getStrength() { return strength; }
    public void setStrength(String strength) { this.strength = strength; }
    public String getDimension() { return dimension; }
    public void setDimension(String dimension) { this.dimension = dimension; }
    public String getEvidenceKind() { return evidenceKind; }
    public void setEvidenceKind(String evidenceKind) { this.evidenceKind = evidenceKind; }
    public Instant getCapturedAt() { return capturedAt; }
    public void setCapturedAt(Instant capturedAt) { this.capturedAt = capturedAt; }
    public String getProvenance() { return provenance; }
    public void setProvenance(String provenance) { this.provenance = provenance; }
    public Integer getSentimentScore() { return sentimentScore; }
    public void setSentimentScore(Integer sentimentScore) { this.sentimentScore = sentimentScore; }
    public java.util.List<String> getObjectionTags() { return objectionTags; }
    public void setObjectionTags(java.util.List<String> objectionTags) { this.objectionTags = objectionTags; }
}
