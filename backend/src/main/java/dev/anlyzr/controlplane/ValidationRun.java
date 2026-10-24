package dev.anlyzr.controlplane;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "validation_runs")
public class ValidationRun {
    @Id private String id;
    @Column(name = "project_id", nullable = false) private String projectId;
    @Column(name = "user_id", nullable = false) private String userId;
    @Column(nullable = false) private String status;
    @Column(nullable = false) private int version = 1;
    @Column(name = "pipeline_version", nullable = false) private String pipelineVersion;
    private String provider;
    private String model;
    @Column(name = "input_idea", columnDefinition = "TEXT") private String inputIdea;
    @Column(name = "input_target_customer", columnDefinition = "TEXT") private String inputTargetCustomer;
    @Column(name = "autonomous_goal") private String autonomousGoal;
    @Column(name = "autonomous_max_iterations") private Integer autonomousMaxIterations;
    @Column(name = "autonomous_constraints", columnDefinition = "TEXT") private String autonomousConstraints;
    @Column(name = "attempt_count", nullable = false) private int attemptCount;
    @Column(name = "idempotency_key", nullable = false) private String idempotencyKey;
    @Column(name = "error_code") private String errorCode;
    @Column(name = "error_message", columnDefinition = "TEXT") private String errorMessage;
    @Column(name = "cancel_requested_at") private Instant cancelRequestedAt;
    @Column(name = "started_at") private Instant startedAt;
    @Column(name = "completed_at") private Instant completedAt;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @PrePersist void create() { if (id == null) id = IdGenerator.newId(); Instant now = Instant.now(); createdAt = now; updatedAt = now; }
    @PreUpdate void update() { updatedAt = Instant.now(); }
    public String getId() { return id; } public String getProjectId() { return projectId; } public void setProjectId(String v) { projectId=v; }
    public String getUserId() { return userId; } public void setUserId(String v) { userId=v; } public String getStatus() { return status; } public void setStatus(String v) { status=v; }
    public int getVersion() { return version; } public void setVersion(int v) { version=v; } public String getPipelineVersion() { return pipelineVersion; } public void setPipelineVersion(String v) { pipelineVersion=v; }
    public String getProvider() { return provider; } public void setProvider(String v) { provider=v; } public String getModel() { return model; } public void setModel(String v) { model=v; }
    public String getAutonomousGoal() { return autonomousGoal; } public void setAutonomousGoal(String v) { autonomousGoal=v; }
    public String getInputIdea() { return inputIdea; } public void setInputIdea(String v) { inputIdea=v; }
    public String getInputTargetCustomer() { return inputTargetCustomer; } public void setInputTargetCustomer(String v) { inputTargetCustomer=v; }
    public Integer getAutonomousMaxIterations() { return autonomousMaxIterations; } public void setAutonomousMaxIterations(Integer v) { autonomousMaxIterations=v; }
    public String getAutonomousConstraints() { return autonomousConstraints; } public void setAutonomousConstraints(String v) { autonomousConstraints=v; }
    public int getAttemptCount() { return attemptCount; } public void setAttemptCount(int v) { attemptCount=v; } public String getIdempotencyKey() { return idempotencyKey; } public void setIdempotencyKey(String v) { idempotencyKey=v; }
    public Instant getCreatedAt() { return createdAt; } public Instant getUpdatedAt() { return updatedAt; } public Instant getCancelRequestedAt() { return cancelRequestedAt; } public void setCancelRequestedAt(Instant v) { cancelRequestedAt=v; }
    public Instant getStartedAt() { return startedAt; } public void setStartedAt(Instant v) { startedAt=v; } public Instant getCompletedAt() { return completedAt; } public void setCompletedAt(Instant v) { completedAt=v; }
}
