package dev.analyzr.domain.metric;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;

@Entity
@Table(name = "business_metrics")
public class BusinessMetric {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private String label;
    @Column(name = "metric_value", nullable = false)
    private String value;
    @Column(nullable = false)
    private String state = "unknown";

    @PrePersist
    protected void onCreate() { if (id == null) id = IdGenerator.newId(); }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getValue() { return value; }
    public void setValue(String value) { this.value = value; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
}
