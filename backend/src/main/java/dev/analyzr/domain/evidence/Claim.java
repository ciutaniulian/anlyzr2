package dev.analyzr.domain.evidence;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;

@Entity
@Table(name = "claims")
public class Claim {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String text;
    @Column(name = "assumption_type", nullable = false)
    private String assumptionType;
    @Column(nullable = false)
    private int confidence = 0;
    @Column(nullable = false)
    private String status = "unverified";

    @PrePersist
    protected void onCreate() { if (id == null) id = IdGenerator.newId(); }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getText() { return text; }
    public void setText(String text) { this.text = text; }
    public String getAssumptionType() { return assumptionType; }
    public void setAssumptionType(String assumptionType) { this.assumptionType = assumptionType; }
    public int getConfidence() { return confidence; }
    public void setConfidence(int confidence) { this.confidence = confidence; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
