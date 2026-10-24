package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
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
    private final ProjectRepository projects; private final ValidationRunRepository runs; private final AgentTaskRepository tasks; private final RunEventRepository events; private final RunArtifactRepository artifacts; private final TeamAccessService teamAccess;
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager entityManager;
    @org.springframework.beans.factory.annotation.Autowired
    public ControlPlaneService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, RunEventRepository events, RunArtifactRepository artifacts, TeamAccessService teamAccess) { this.projects=projects;this.runs=runs;this.tasks=tasks;this.events=events;this.artifacts=artifacts;this.teamAccess=teamAccess; }
    public ControlPlaneService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, RunEventRepository events, RunArtifactRepository artifacts) { this(projects,runs,tasks,events,artifacts,null); }

    @Transactional public ValidationRun start(String userId, String projectId, String idempotencyKey, String pipelineVersion, String provider, String model) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Idempotency-Key is required");
        if (teamAccess != null) teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN);
        var existing=runs.findByUserIdAndIdempotencyKey(userId,idempotencyKey); if(existing.isPresent()) return replayOrReject(existing.get(), projectId, pipelineVersion, provider, model);
        if (teamAccess == null && !projects.existsByIdAndUserId(projectId,userId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Project not found");
        ValidationRun run=new ValidationRun(); run.setProjectId(projectId);run.setUserId(userId);run.setStatus("queued");run.setPipelineVersion(normalizedPipelineVersion(pipelineVersion));run.setProvider(provider);run.setModel(model);run.setIdempotencyKey(idempotencyKey);
        projects.findById(projectId).ifPresent(project -> { run.setInputIdea(project.getOriginalIdea()); run.setInputTargetCustomer(project.getTargetCustomer()); });
        try { runs.saveAndFlush(run); } catch (DataIntegrityViolationException ignored) { return replayAfterConcurrentInsert(userId, idempotencyKey, projectId, pipelineVersion, provider, model); }
        for(String role:ROLES){AgentTask task=new AgentTask();task.setRunId(run.getId());task.setRole(role);task.setStatus("queued");task.setProvider(provider);task.setModel(model);tasks.save(task);} event(run,"run.queued",userId,"{\"taskCount\":6}"); return run;
    }
    @Transactional(readOnly=true) public ValidationRun get(String userId,String projectId,String runId){return owned(userId,projectId,runId);}
    @Transactional(readOnly=true) public List<RunEvent> events(String userId,String projectId,String runId){owned(userId,projectId,runId);return events.findByRunIdOrderByCreatedAtAsc(runId);}
    @Transactional(readOnly=true) public List<RunArtifact> artifacts(String userId,String projectId,String runId){owned(userId,projectId,runId);return artifacts.findByRunIdOrderByCreatedAtAsc(runId);}
    @Transactional public ValidationRun cancel(String userId,String projectId,String runId) {
        if(teamAccess!=null)teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN);
        ValidationRun run=owned(userId,projectId,runId);
        lock(run);
        if(run.getStatus().equals("completed")||run.getStatus().equals("cancelled")) return run;
        for (AgentTask task : tasks.findByRunIdOrderById(runId)) if (!"completed".equals(task.getStatus())) {
            task.setStatus("cancelled"); task.setLeaseUntil(null); task.setClaimedAt(null);
        }
        run.setStatus("cancelled");run.setCancelRequestedAt(Instant.now());run.setCompletedAt(Instant.now());
        event(run,"run.cancelled",userId,"{}");return run;
    }
    @Transactional public ValidationRun retry(String userId,String projectId,String runId) {
        if(teamAccess!=null)teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN);
        ValidationRun run=owned(userId,projectId,runId);
        lock(run);
        if(!run.getStatus().equals("failed")&&!run.getStatus().equals("cancelled")) throw new ResponseStatusException(HttpStatus.CONFLICT,"Only failed or cancelled runs can be retried");
        if (run.getInputIdea() == null || run.getInputTargetCustomer() == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Start a new run to capture its starting inputs");
        if(run.getAttemptCount()>=2)throw new ResponseStatusException(HttpStatus.CONFLICT,"Retry limit reached");
        for (AgentTask task : tasks.findByRunIdOrderById(runId)) if (!"completed".equals(task.getStatus())) {
            task.setStatus("queued"); task.setAttemptCount(0); task.setClaimedAt(null); task.setLeaseUntil(null);
            task.setErrorCode(null); task.setErrorMessage(null);
        }
        run.setAttemptCount(run.getAttemptCount()+1);run.setVersion(run.getVersion()+1);run.setStatus("queued");
        run.setCompletedAt(null);run.setCancelRequestedAt(null);
        event(run,"run.retried",userId,"{\"attempt\":"+run.getAttemptCount()+"}");return run;
    }
    private void lock(ValidationRun run) {
        if (entityManager != null) entityManager.refresh(run, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
    }
    private ValidationRun owned(String userId,String projectId,String runId){
        if(teamAccess!=null) {
            teamAccess.requireProject(userId,projectId);
            return runs.findById(runId).filter(run -> run.getProjectId().equals(projectId))
                    .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation run not found"));
        }
        return runs.findByIdAndUserIdAndProjectId(runId,userId,projectId).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation run not found"));
    }
    private ValidationRun replayAfterConcurrentInsert(String userId,String key,String projectId,String pipelineVersion,String provider,String model) { return replayOrReject(runs.findByUserIdAndIdempotencyKey(userId,key).orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,"Concurrent idempotency request could not be resolved")),projectId,pipelineVersion,provider,model); }
    private ValidationRun replayOrReject(ValidationRun run,String projectId,String pipelineVersion,String provider,String model) { if(!run.getProjectId().equals(projectId)||!run.getPipelineVersion().equals(normalizedPipelineVersion(pipelineVersion))||!java.util.Objects.equals(run.getProvider(),provider)||!java.util.Objects.equals(run.getModel(),model)) throw new ResponseStatusException(HttpStatus.CONFLICT,"Idempotency key was already used with different input"); return run; }
    private String normalizedPipelineVersion(String value) { return value == null || value.isBlank() ? "v1" : value; }
    private void event(ValidationRun run,String type,String actor,String payload){RunEvent event=new RunEvent();event.setRunId(run.getId());event.setEventType(type);event.setActorType("user");event.setActorId(actor);event.setPayloadJson(payload);events.save(event);}
}
