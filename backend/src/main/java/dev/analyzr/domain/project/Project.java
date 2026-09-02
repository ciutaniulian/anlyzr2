package dev.analyzr.domain.project;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "projects")
public class Project {

    @Id
    private String id;

    @Column(name = "user_id", nullable = false)
    private String userId;

    @Column(nullable = false)
    private String name;

    @Column(name = "original_idea", nullable = false, columnDefinition = "TEXT")
    private String originalIdea;

    @Column(name = "target_customer", nullable = false)
    private String targetCustomer;

    @Column(nullable = false)
    private String stage = "idea";

    @Column(nullable = false)
    private String decision = "research_more";

    @Column(name = "recommended_decision")
    private String recommendedDecision;

    @Column(name = "user_decision")
    private String userDecision;

    @Column(nullable = false)
    private int confidence = 0;

    @Column(nullable = false)
    private String health = "unknown";

    @Column(name = "is_archived", nullable = false)
    private boolean isArchived = false;

    @Column(name = "archived_at")
    private Instant archivedAt;

    @Column(name = "business_category")
    private String businessCategory;

    @Column(nullable = false)
    private boolean synthetic = true;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    // System recommendation provenance
    @Column(name = "verdict_reason", columnDefinition = "TEXT")
    private String verdictReason;
    @Column(name = "strongest_support", columnDefinition = "TEXT")
    private String strongestSupport;
    @Column(name = "strongest_contradiction", columnDefinition = "TEXT")
    private String strongestContradiction;
    @Column(name = "biggest_unknown", columnDefinition = "TEXT")
    private String biggestUnknown;
    @Column(name = "next_recommended_action", columnDefinition = "TEXT")
    private String nextRecommendedAction;

    // User decision provenance
    @Column(name = "user_verdict_reason", columnDefinition = "TEXT")
    private String userVerdictReason;
    @Column(name = "user_strongest_support", columnDefinition = "TEXT")
    private String userStrongestSupport;
    @Column(name = "user_strongest_contradiction", columnDefinition = "TEXT")
    private String userStrongestContradiction;
    @Column(name = "user_biggest_unknown", columnDefinition = "TEXT")
    private String userBiggestUnknown;
    @Column(name = "user_next_recommended_action", columnDefinition = "TEXT")
    private String userNextRecommendedAction;

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        Instant now = Instant.now();
        if (createdAt == null) createdAt = now;
        if (updatedAt == null) updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = Instant.now();
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getOriginalIdea() { return originalIdea; }
    public void setOriginalIdea(String originalIdea) { this.originalIdea = originalIdea; }
    public String getTargetCustomer() { return targetCustomer; }
    public void setTargetCustomer(String targetCustomer) { this.targetCustomer = targetCustomer; }
    public String getStage() { return stage; }
    public void setStage(String stage) { this.stage = stage; }
    public String getDecision() { return decision; }
    public void setDecision(String decision) { this.decision = decision; }
    public String getRecommendedDecision() { return recommendedDecision; }
    public void setRecommendedDecision(String recommendedDecision) { this.recommendedDecision = recommendedDecision; }
    public String getUserDecision() { return userDecision; }
    public void setUserDecision(String userDecision) { this.userDecision = userDecision; }
    public int getConfidence() { return confidence; }
    public void setConfidence(int confidence) { this.confidence = confidence; }
    public String getHealth() { return health; }
    public void setHealth(String health) { this.health = health; }
    public boolean isArchived() { return isArchived; }
    public void setArchived(boolean archived) { isArchived = archived; }
    public Instant getArchivedAt() { return archivedAt; }
    public void setArchivedAt(Instant archivedAt) { this.archivedAt = archivedAt; }
    public String getBusinessCategory() { return businessCategory; }
    public void setBusinessCategory(String businessCategory) { this.businessCategory = businessCategory; }
    public boolean isSynthetic() { return synthetic; }
    public void setSynthetic(boolean synthetic) { this.synthetic = synthetic; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public String getVerdictReason() { return verdictReason; }
    public void setVerdictReason(String verdictReason) { this.verdictReason = verdictReason; }
    public String getStrongestSupport() { return strongestSupport; }
    public void setStrongestSupport(String strongestSupport) { this.strongestSupport = strongestSupport; }
    public String getStrongestContradiction() { return strongestContradiction; }
    public void setStrongestContradiction(String strongestContradiction) { this.strongestContradiction = strongestContradiction; }
    public String getBiggestUnknown() { return biggestUnknown; }
    public void setBiggestUnknown(String biggestUnknown) { this.biggestUnknown = biggestUnknown; }
    public String getNextRecommendedAction() { return nextRecommendedAction; }
    public void setNextRecommendedAction(String nextRecommendedAction) { this.nextRecommendedAction = nextRecommendedAction; }
    public String getUserVerdictReason() { return userVerdictReason; }
    public void setUserVerdictReason(String userVerdictReason) { this.userVerdictReason = userVerdictReason; }
    public String getUserStrongestSupport() { return userStrongestSupport; }
    public void setUserStrongestSupport(String userStrongestSupport) { this.userStrongestSupport = userStrongestSupport; }
    public String getUserStrongestContradiction() { return userStrongestContradiction; }
    public void setUserStrongestContradiction(String userStrongestContradiction) { this.userStrongestContradiction = userStrongestContradiction; }
    public String getUserBiggestUnknown() { return userBiggestUnknown; }
    public void setUserBiggestUnknown(String userBiggestUnknown) { this.userBiggestUnknown = userBiggestUnknown; }
    public String getUserNextRecommendedAction() { return userNextRecommendedAction; }
    public void setUserNextRecommendedAction(String userNextRecommendedAction) { this.userNextRecommendedAction = userNextRecommendedAction; }
}
