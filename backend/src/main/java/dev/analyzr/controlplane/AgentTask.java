package dev.analyzr.controlplane;

import dev.analyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name = "agent_tasks")
public class AgentTask {
    @Id private String id; @Column(name="run_id", nullable=false) private String runId; @Column(nullable=false) private String role; @Column(nullable=false) private String status;
    @Column(nullable=false) private int version=1; private String provider; private String model; @Column(name="attempt_count", nullable=false) private int attemptCount; @Column(name="max_attempts", nullable=false) private int maxAttempts=2;
    @PrePersist void create(){if(id==null)id=IdGenerator.newId();}
    public String getId(){return id;} public void setRunId(String v){runId=v;} public String getRunId(){return runId;} public void setRole(String v){role=v;} public String getRole(){return role;} public void setStatus(String v){status=v;} public String getStatus(){return status;} public void setProvider(String v){provider=v;} public void setModel(String v){model=v;}
}
