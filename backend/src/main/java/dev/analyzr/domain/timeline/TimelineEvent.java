package dev.analyzr.domain.timeline;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "timeline_events")
public class TimelineEvent {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private Instant timestamp;
    @Column(nullable = false)
    private String label;
    @Column(columnDefinition = "TEXT")
    private String detail;
    @Column(nullable = false)
    private String type = "project";

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (timestamp == null) timestamp = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public Instant getTimestamp() { return timestamp; }
    public void setTimestamp(Instant timestamp) { this.timestamp = timestamp; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getDetail() { return detail; }
    public void setDetail(String detail) { this.detail = detail; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
}
