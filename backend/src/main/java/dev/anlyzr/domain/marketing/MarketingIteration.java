package dev.anlyzr.domain.marketing;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "marketing_iterations")
public class MarketingIteration {
    @Id private String id;
    @Column(name = "project_id", nullable = false) private String projectId;
    @Column(name = "experiment_id") private String experimentId;
    @Column(name = "previous_message", columnDefinition = "TEXT") private String previousMessage;
    @Column(name = "new_hypothesis", nullable = false, columnDefinition = "TEXT") private String newHypothesis;
    @Column(name = "new_positioning", columnDefinition = "TEXT") private String newPositioning;
    @Column(nullable = false, columnDefinition = "TEXT") private String headline;
    @Column(name = "value_proposition", columnDefinition = "TEXT") private String valueProposition;
    @Column(columnDefinition = "TEXT") private String cta;
    @Column(columnDefinition = "TEXT") private String channel;
    @Column(name = "expected_effect", columnDefinition = "TEXT") private String expectedEffect;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;

    @PrePersist void create() { if (id == null) id = IdGenerator.newId(); if (createdAt == null) createdAt = Instant.now(); }
    public String getId() { return id; }
    public String getProjectId() { return projectId; } public void setProjectId(String v) { projectId = v; }
    public String getExperimentId() { return experimentId; } public void setExperimentId(String v) { experimentId = v; }
    public String getPreviousMessage() { return previousMessage; } public void setPreviousMessage(String v) { previousMessage = v; }
    public String getNewHypothesis() { return newHypothesis; } public void setNewHypothesis(String v) { newHypothesis = v; }
    public String getNewPositioning() { return newPositioning; } public void setNewPositioning(String v) { newPositioning = v; }
    public String getHeadline() { return headline; } public void setHeadline(String v) { headline = v; }
    public String getValueProposition() { return valueProposition; } public void setValueProposition(String v) { valueProposition = v; }
    public String getCta() { return cta; } public void setCta(String v) { cta = v; }
    public String getChannel() { return channel; } public void setChannel(String v) { channel = v; }
    public String getExpectedEffect() { return expectedEffect; } public void setExpectedEffect(String v) { expectedEffect = v; }
    public Instant getCreatedAt() { return createdAt; }
}
