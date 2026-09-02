package dev.analyzr.controlplane;

import dev.analyzr.domain.project.ProjectRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.List;

@Service
public class ControlPlaneService {
    private static final List<String> ROLES = List.of("opportunity_researcher_a", "opportunity_researcher_b", "synthesizer", "demand_critic", "feasibility_critic", "arbiter");
    private final ProjectRepository projects; private final ValidationRunRepository runs; private final AgentTaskRepository tasks; private final RunEventRepository events; private final RunArtifactRepository artifacts;
    public ControlPlaneService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, RunEventRepository events, RunArtifactRepository artifacts) { this.projects=projects;this.runs=runs;this.tasks=tasks;this.events=events;this.artifacts=artifacts; }

    @Transactional public ValidationRun start(String userId, String projectId, String idempotencyKey, String pipelineVersion, String provider, String model) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Idempotency-Key is required");
        var existing=runs.findByUserIdAndIdempotencyKey(userId,idempotencyKey); if(existing.isPresent()) return replayOrReject(existing.get(), projectId, pipelineVersion, provider, model);
        if (!projects.existsByIdAndUserId(projectId,userId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Project not found");
        ValidationRun run=new ValidationRun(); run.setProjectId(projectId);run.setUserId(userId);run.setStatus("queued");run.setPipelineVersion(normalizedPipelineVersion(pipelineVersion));run.setProvider(provider);run.setModel(model);run.setIdempotencyKey(idempotencyKey);
        try { runs.saveAndFlush(run); } catch (DataIntegrityViolationException ignored) { return replayAfterConcurrentInsert(userId, idempotencyKey, projectId, pipelineVersion, provider, model); }
        for(String role:ROLES){AgentTask task=new AgentTask();task.setRunId(run.getId());task.setRole(role);task.setStatus("queued");task.setProvider(provider);task.setModel(model);tasks.save(task);} event(run,"run.queued",userId,"{\"taskCount\":6}"); return run;
    }
    @Transactional(readOnly=true) public ValidationRun get(String userId,String projectId,String runId){return owned(userId,projectId,runId);}
    @Transactional(readOnly=true) public List<RunEvent> events(String userId,String projectId,String runId){owned(userId,projectId,runId);return events.findByRunIdOrderByCreatedAtAsc(runId);}
    @Transactional(readOnly=true) public List<RunArtifact> artifacts(String userId,String projectId,String runId){owned(userId,projectId,runId);return artifacts.findByRunIdOrderByCreatedAtAsc(runId);}
    @Transactional public ValidationRun cancel(String userId,String projectId,String runId){ValidationRun run=owned(userId,projectId,runId);if(run.getStatus().equals("completed")||run.getStatus().equals("cancelled")) return run;run.setStatus("cancelled");run.setCancelRequestedAt(Instant.now());run.setCompletedAt(Instant.now());event(run,"run.cancelled",userId,"{}");return run;}
    @Transactional public ValidationRun retry(String userId,String projectId,String runId){ValidationRun run=owned(userId,projectId,runId);if(!run.getStatus().equals("failed")&&!run.getStatus().equals("cancelled")) throw new ResponseStatusException(HttpStatus.CONFLICT,"Only failed or cancelled runs can be retried");if(run.getAttemptCount()>=2)throw new ResponseStatusException(HttpStatus.CONFLICT,"Retry limit reached");run.setAttemptCount(run.getAttemptCount()+1);run.setVersion(run.getVersion()+1);run.setStatus("queued");run.setCompletedAt(null);run.setCancelRequestedAt(null);event(run,"run.retried",userId,"{\"attempt\":"+run.getAttemptCount()+"}");return run;}
    private ValidationRun owned(String userId,String projectId,String runId){return runs.findByIdAndUserIdAndProjectId(runId,userId,projectId).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation run not found"));}
    private ValidationRun replayAfterConcurrentInsert(String userId,String key,String projectId,String pipelineVersion,String provider,String model) { return replayOrReject(runs.findByUserIdAndIdempotencyKey(userId,key).orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,"Concurrent idempotency request could not be resolved")),projectId,pipelineVersion,provider,model); }
    private ValidationRun replayOrReject(ValidationRun run,String projectId,String pipelineVersion,String provider,String model) { if(!run.getProjectId().equals(projectId)||!run.getPipelineVersion().equals(normalizedPipelineVersion(pipelineVersion))||!java.util.Objects.equals(run.getProvider(),provider)||!java.util.Objects.equals(run.getModel(),model)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Idempotency key was already used with different input"); return run; }
    private String normalizedPipelineVersion(String value) { return value == null || value.isBlank() ? "v1" : value; }
    private void event(ValidationRun run,String type,String actor,String payload){RunEvent event=new RunEvent();event.setRunId(run.getId());event.setEventType(type);event.setActorType("user");event.setActorId(actor);event.setPayloadJson(payload);events.save(event);}
}
