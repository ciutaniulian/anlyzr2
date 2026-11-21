package dev.anlyzr.domain.campaign;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Entity
@Table(name = "campaigns")
public class Campaign {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(nullable = false)
    private String name;
    @Column
    private String target;
    @Column(name = "pain_hypothesis", columnDefinition = "TEXT")
    private String painHypothesis;
    @Column(name = "value_prop", columnDefinition = "TEXT")
    private String valueProp;
    @Column(columnDefinition = "TEXT")
    private String ask;
    @Column(nullable = false)
    private String tone = "direct";
    @Column(name = "batch_size", nullable = false)
    private int batchSize = 0;
    @Column(nullable = false)
    private String status = "draft";
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "campaign_exclusions", joinColumns = @JoinColumn(name = "campaign_id"))
    @Column(name = "exclusion")
    private List<String> exclusions = new ArrayList<>();

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "campaign_ready_prospect_ids", joinColumns = @JoinColumn(name = "campaign_id"))
    @Column(name = "prospect_id")
    private Set<String> readyProspectIds = new HashSet<>();

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "campaign_needs_review_prospect_ids", joinColumns = @JoinColumn(name = "campaign_id"))
    @Column(name = "prospect_id")
    private Set<String> needsReviewProspectIds = new HashSet<>();

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "campaign_rejected_prospect_ids", joinColumns = @JoinColumn(name = "campaign_id"))
    @Column(name = "prospect_id")
    private Set<String> rejectedProspectIds = new HashSet<>();

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getTarget() { return target; }
    public void setTarget(String target) { this.target = target; }
    public String getPainHypothesis() { return painHypothesis; }
    public void setPainHypothesis(String painHypothesis) { this.painHypothesis = painHypothesis; }
    public String getValueProp() { return valueProp; }
    public void setValueProp(String valueProp) { this.valueProp = valueProp; }
    public String getAsk() { return ask; }
    public void setAsk(String ask) { this.ask = ask; }
    public String getTone() { return tone; }
    public void setTone(String tone) { this.tone = tone; }
    public int getBatchSize() { return batchSize; }
    public void setBatchSize(int batchSize) { this.batchSize = batchSize; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public List<String> getExclusions() { return exclusions; }
    public void setExclusions(List<String> exclusions) { this.exclusions = exclusions; }
    public Set<String> getReadyProspectIds() { return readyProspectIds; }
    public void setReadyProspectIds(Set<String> readyProspectIds) { this.readyProspectIds = readyProspectIds; }
    public Set<String> getNeedsReviewProspectIds() { return needsReviewProspectIds; }
    public void setNeedsReviewProspectIds(Set<String> needsReviewProspectIds) { this.needsReviewProspectIds = needsReviewProspectIds; }
    public Set<String> getRejectedProspectIds() { return rejectedProspectIds; }
    public void setRejectedProspectIds(Set<String> rejectedProspectIds) { this.rejectedProspectIds = rejectedProspectIds; }
}
