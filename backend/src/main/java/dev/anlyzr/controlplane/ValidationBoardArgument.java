package dev.anlyzr.controlplane;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "validation_board_arguments")
public class ValidationBoardArgument {
    @Id private String id;
    @Column(name = "run_id", nullable = false) private String runId;
    @Column(name = "task_id", nullable = false) private String taskId;
    @Column(nullable = false) private String kind;
    @Column(name = "target_claim_id") private String targetClaimId;
    @Column(nullable = false, columnDefinition = "TEXT") private String statement;
    @Column(nullable = false) private String status = "open";
    @Column(name = "evidence_json", columnDefinition = "TEXT") private String evidenceJson;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @PrePersist void create() { if (id == null) id = IdGenerator.newId(); if (createdAt == null) createdAt = Instant.now(); }
    public String getId() { return id; } public String getRunId() { return runId; } public String getTaskId() { return taskId; } public String getKind() { return kind; } public String getTargetClaimId() { return targetClaimId; } public String getStatement() { return statement; } public String getStatus() { return status; } public String getEvidenceJson() { return evidenceJson; } public Instant getCreatedAt() { return createdAt; }
    public void setRunId(String value) { runId = value; } public void setTaskId(String value) { taskId = value; } public void setKind(String value) { kind = value; } public void setTargetClaimId(String value) { targetClaimId = value; } public void setStatement(String value) { statement = value; } public void setStatus(String value) { status = value; } public void setEvidenceJson(String value) { evidenceJson = value; }
}
