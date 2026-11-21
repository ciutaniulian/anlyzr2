package dev.anlyzr.domain.evidence;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "sources")
public class Source {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private String title;
    @Column(nullable = false)
    private String type;
    @Column
    private String publisher;
    @Column(length = 2000)
    private String url;
    @Column(nullable = false)
    private String status = "unverified";
    @Column(columnDefinition = "TEXT")
    private String note;
    @Column(name = "captured_at", nullable = false, updatable = false)
    private Instant capturedAt;

    @Transient
    private String kind;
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
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public String getPublisher() { return publisher; }
    public void setPublisher(String publisher) { this.publisher = publisher; }
    public String getUrl() { return url; }
    public void setUrl(String url) { this.url = url; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public Instant getCapturedAt() { return capturedAt; }
    public void setCapturedAt(Instant capturedAt) { this.capturedAt = capturedAt; }
    public String getKind() { return kind; }
    public void setKind(String kind) { this.kind = kind; }
    public String getProvenance() { return provenance; }
    public void setProvenance(String provenance) { this.provenance = provenance; }
    public Integer getSentimentScore() { return sentimentScore; }
    public void setSentimentScore(Integer sentimentScore) { this.sentimentScore = sentimentScore; }
    public java.util.List<String> getObjectionTags() { return objectionTags; }
    public void setObjectionTags(java.util.List<String> objectionTags) { this.objectionTags = objectionTags; }
}
