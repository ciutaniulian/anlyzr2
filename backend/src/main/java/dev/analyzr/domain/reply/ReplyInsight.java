package dev.analyzr.domain.reply;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;

@Entity
@Table(name = "reply_insights")
public class ReplyInsight {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private String label;
    @Column(nullable = false)
    private int count = 0;
    @Column(name = "evidence_id")
    private String evidenceId;

    @PrePersist
    protected void onCreate() { if (id == null) id = IdGenerator.newId(); }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public int getCount() { return count; }
    public void setCount(int count) { this.count = count; }
    public String getEvidenceId() { return evidenceId; }
    public void setEvidenceId(String evidenceId) { this.evidenceId = evidenceId; }
}
