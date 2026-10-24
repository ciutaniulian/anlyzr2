package dev.anlyzr.controlplane;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "agent_tasks")
public class AgentTask {
    @Column(nullable=false) private int iteration = 1;
    public int getIteration() { return iteration; }
    public void setIteration(int value) { iteration = value; }
    @Id private String id; @Column(name="run_id", nullable=false) private String runId; @Column(nullable=false) private String role; @Column(nullable=false) private String status;
    @Column(nullable=false) private int version=1; private String provider; private String model; @Column(name="attempt_count", nullable=false) private int attemptCount; @Column(name="max_attempts", nullable=false) private int maxAttempts=2;
    @Column(nullable=false) private String phase="investigation"; @Column(name="lease_until") private Instant leaseUntil; @Column(name="claimed_at") private Instant claimedAt;
    @Column(name="input_tokens", nullable=false) private long inputTokens; @Column(name="output_tokens", nullable=false) private long outputTokens; @Column(name="latency_ms", nullable=false) private long latencyMs;
    @Column(name="error_code") private String errorCode; @Column(name="error_message", columnDefinition="TEXT") private String errorMessage;
    @PrePersist void create(){if(id==null)id=IdGenerator.newId();}
    public String getId(){return id;} public void setRunId(String v){runId=v;} public String getRunId(){return runId;} public void setRole(String v){role=v;} public String getRole(){return role;} public void setStatus(String v){status=v;} public String getStatus(){return status;} public void setProvider(String v){provider=v;} public String getProvider(){return provider;} public void setModel(String v){model=v;} public String getModel(){return model;}
    public String getPhase(){return phase;} public void setPhase(String v){phase=v;} public Instant getLeaseUntil(){return leaseUntil;} public void setLeaseUntil(Instant v){leaseUntil=v;} public Instant getClaimedAt(){return claimedAt;} public void setClaimedAt(Instant v){claimedAt=v;}
    public int getAttemptCount(){return attemptCount;} public void setAttemptCount(int v){attemptCount=v;} public int getMaxAttempts(){return maxAttempts;} public void setMaxAttempts(int v){maxAttempts=v;}
    public long getInputTokens(){return inputTokens;} public void setInputTokens(long v){inputTokens=v;} public long getOutputTokens(){return outputTokens;} public void setOutputTokens(long v){outputTokens=v;} public long getLatencyMs(){return latencyMs;} public void setLatencyMs(long v){latencyMs=v;}
    public String getErrorCode(){return errorCode;} public void setErrorCode(String v){errorCode=v;} public String getErrorMessage(){return errorMessage;} public void setErrorMessage(String v){errorMessage=v;}
}
