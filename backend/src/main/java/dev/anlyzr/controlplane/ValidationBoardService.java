package dev.anlyzr.controlplane;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.*;
import dev.anlyzr.domain.hypothesis.*;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.SharedRateLimiter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

/** Durable, dependency-aware board. Providers submit structured conclusions; this service never fabricates research. */
@Service
public class ValidationBoardService {
    public static final String PIPELINE_FULL_V1 = "validation-board-v1";
    public static final String PIPELINE_TRIAD_V1 = "validation-board-triad-v1";
    private static final List<Spec> SPECS = List.of(
        new Spec("problem_investigator", "investigation", List.of()), new Spec("icp_investigator", "investigation", List.of()), new Spec("market_investigator", "investigation", List.of()), new Spec("competitive_investigator", "investigation", List.of()), new Spec("distribution_investigator", "investigation", List.of()), new Spec("economics_investigator", "investigation", List.of()),
        new Spec("prosecutor", "adversarial", List.of("problem_investigator", "icp_investigator", "market_investigator", "competitive_investigator", "distribution_investigator", "economics_investigator")), new Spec("defender", "adversarial", List.of("prosecutor")), new Spec("judge", "adjudication", List.of("defender")), new Spec("experiment_designer", "experimentation", List.of("judge")));
    private static final List<Spec> TRIAD_SPECS = List.of(
        new Spec("problem_investigator", "investigation", List.of()),
        new Spec("distribution_investigator", "investigation", List.of()),
        new Spec("prosecutor", "adversarial", List.of("problem_investigator", "distribution_investigator")));
    private final ProjectRepository projects; private final ValidationRunRepository runs; private final AgentTaskRepository tasks; private final TaskDependencyRepository dependencies; private final RunArtifactRepository artifacts; private final ValidationBoardArgumentRepository arguments; private final RunEventRepository events; private final ClaimRepository claims; private final EvidenceRepository evidence; private final SourceRepository sources; private final HypothesisRepository hypotheses; private final ExperimentRepository experiments; private final ObjectMapper json; private final TeamAccessService teamAccess; private final BoardRunAvailability availability; private final SharedRateLimiter startLimiter;
    @Value("${anlyzr.board.rate-limit.max-starts-per-workspace:${ANLYZR_BOARD_RATE_LIMIT_PER_WORKSPACE:3}}") private int maxStartsPerWorkspace = 3;
    @Value("${anlyzr.board.limits.max-concurrent-runs:0}") private int maxConcurrentRuns;
    @Value("${anlyzr.board.limits.max-runs-per-user:0}") private int maxRunsPerUser;
    @Value("${anlyzr.board.limits.max-global-runs:0}") private int maxGlobalRuns;
    private final OperationalAuditService audit;
    @jakarta.persistence.PersistenceContext private jakarta.persistence.EntityManager entityManager;
    @org.springframework.beans.factory.annotation.Autowired
    public ValidationBoardService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, TaskDependencyRepository dependencies, RunArtifactRepository artifacts, ValidationBoardArgumentRepository arguments, RunEventRepository events, ClaimRepository claims, EvidenceRepository evidence, SourceRepository sources, HypothesisRepository hypotheses, ExperimentRepository experiments, ObjectMapper json, TeamAccessService teamAccess, BoardRunAvailability availability, SharedRateLimiter startLimiter, OperationalAuditService audit) { this.projects=projects;this.runs=runs;this.tasks=tasks;this.dependencies=dependencies;this.artifacts=artifacts;this.arguments=arguments;this.events=events;this.claims=claims;this.evidence=evidence;this.sources=sources;this.hypotheses=hypotheses;this.experiments=experiments;this.json=json;this.teamAccess=teamAccess;this.availability=availability;this.startLimiter=startLimiter;this.audit=audit; }



    public ValidationBoardService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, TaskDependencyRepository dependencies, RunArtifactRepository artifacts, ValidationBoardArgumentRepository arguments, RunEventRepository events, ClaimRepository claims, EvidenceRepository evidence, SourceRepository sources, HypothesisRepository hypotheses, ExperimentRepository experiments, ObjectMapper json, TeamAccessService teamAccess, BoardRunAvailability availability, SharedRateLimiter startLimiter) { this(projects,runs,tasks,dependencies,artifacts,arguments,events,claims,evidence,sources,hypotheses,experiments,json,teamAccess,availability,startLimiter,null); }
    public ValidationBoardService(ProjectRepository projects, ValidationRunRepository runs, AgentTaskRepository tasks, TaskDependencyRepository dependencies, RunArtifactRepository artifacts, ValidationBoardArgumentRepository arguments, RunEventRepository events, ClaimRepository claims, EvidenceRepository evidence, SourceRepository sources, HypothesisRepository hypotheses, ExperimentRepository experiments, ObjectMapper json) { this(projects,runs,tasks,dependencies,artifacts,arguments,events,claims,evidence,sources,hypotheses,experiments,json,null,null,null,null); }
    public void requireStartAvailable() { if (availability != null) availability.requireReady(); }
    public static String resolvePipelineVersion(String mode) {
        if (mode == null || mode.isBlank() || "full_board".equalsIgnoreCase(mode.trim()) || PIPELINE_FULL_V1.equalsIgnoreCase(mode.trim())) {
            return PIPELINE_FULL_V1;
        }
        if ("quick_triad".equalsIgnoreCase(mode.trim()) || PIPELINE_TRIAD_V1.equalsIgnoreCase(mode.trim())) {
            return PIPELINE_TRIAD_V1;
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported validation board mode: " + mode);
    }
    @Transactional public ValidationRun start(String userId, String projectId, String key, String provider, String model) {
        return startQueued(userId, projectId, key, provider, model, "VALIDATION_BOARD_STARTED", PIPELINE_FULL_V1);
    }
    @Transactional public ValidationRun start(String userId, String projectId, String key, String provider, String model, String mode) {
        return startQueued(userId, projectId, key, provider, model, "VALIDATION_BOARD_STARTED", resolvePipelineVersion(mode));
    }
    private ValidationRun startQueued(String userId, String projectId, String key, String provider, String model, String auditAction) {
        return startQueued(userId, projectId, key, provider, model, auditAction, PIPELINE_FULL_V1);
    }
    private ValidationRun startQueued(String userId, String projectId, String key, String provider, String model, String auditAction, String pipelineVersion) {
        if(key==null||key.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Idempotency-Key is required");
        Project authorizedProject = teamAccess!=null ? teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN) : null;
        requireStartAvailable();
        // Hold admission until this transaction inserts the run; counts alone race across workspaces.
        if (entityManager != null && (maxGlobalRuns > 0 || maxRunsPerUser > 0 || maxConcurrentRuns > 0)) {
            entityManager.createNativeQuery("SELECT id FROM ai_call_budget WHERE id = 1 FOR UPDATE").getSingleResult();
        }
        var replay=runs.findByUserIdAndIdempotencyKey(userId,key); if(replay.isPresent()) { if(!replay.get().getProjectId().equals(projectId)||!pipelineVersion.equals(replay.get().getPipelineVersion())) throw new ResponseStatusException(HttpStatus.CONFLICT,"Idempotency key was already used with different input"); return replay.get(); }
        if(teamAccess==null&&!projects.existsByIdAndUserId(projectId,userId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Project not found");
        if (maxGlobalRuns > 0 && runs.count() >= maxGlobalRuns) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Global test run budget reached. New validations are paused.");
        }
        if (maxRunsPerUser > 0 && runs.countByUserId(userId) >= maxRunsPerUser) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "User run quota reached (" + maxRunsPerUser + " runs). Contact administrator to increase quota.");
        }
        if (maxConcurrentRuns > 0 && runs.countByStatusIn(List.of("queued", "running")) >= maxConcurrentRuns) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "System concurrency limit reached. Please wait for ongoing runs to finish.");
        }
        Project targetProject = authorizedProject != null ? authorizedProject : projects.findById(projectId).orElse(null);
        if (targetProject != null) {
            if (targetProject.getOriginalIdea() != null && targetProject.getOriginalIdea().length() > 5000) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Project idea exceeds maximum allowed length (5000 characters).");
            }
            if (targetProject.getTargetCustomer() != null && targetProject.getTargetCustomer().length() > 2000) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target customer exceeds maximum allowed length (2000 characters).");
            }
        }
        if(startLimiter!=null) {
            String workspaceOwner = authorizedProject!=null ? authorizedProject.getUserId() : userId;
            SharedRateLimiter.Decision decision = startLimiter.consume("board-workspace:"+workspaceOwner,maxStartsPerWorkspace);
            if(!decision.allowed()) throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Validation board limit reached. Retry in "+decision.retryAfterSeconds()+" seconds.");
        }
        ValidationRun run=new ValidationRun();run.setProjectId(projectId);run.setUserId(userId);run.setStatus("queued");run.setPipelineVersion(pipelineVersion);run.setProvider(provider);run.setModel(model);run.setIdempotencyKey(key);
        if (targetProject != null) { run.setInputIdea(targetProject.getOriginalIdea()); run.setInputTargetCustomer(targetProject.getTargetCustomer()); }
        runs.saveAndFlush(run);
        enqueueIteration(run, 1);
        int taskCount = specsFor(run).size();
        event(run,"board.queued","user",userId,"{\"taskCount\":"+taskCount+"}");
        if (audit != null) audit.record(userId, projectId, auditAction, "VALIDATION_RUN", run.getId(), "SUCCEEDED");
        return run;
    }
    @Transactional public ValidationRun startAutonomous(String userId, String projectId, String goal, int maxIterations, String constraints) {
        if (goal == null || !Set.of("validate_current_idea", "find_strongest_positioning", "stress_test_business_model", "explore_pivot_options").contains(goal)
                || !Set.of(1, 3, 5).contains(maxIterations)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid autonomous validation goal or iteration limit");
        }
        if (constraints != null && constraints.length() > 4000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Constraints are too long");
        }
        ValidationRun run = startQueued(userId, projectId, "autonomous:" + UUID.randomUUID(), null, null, "AUTONOMOUS_VALIDATION_STARTED");
        run.setAutonomousGoal(goal);
        run.setAutonomousMaxIterations(maxIterations);
        run.setAutonomousConstraints(constraints == null || constraints.isBlank() ? null : constraints.trim());
        return run;
    }
    @Transactional public Optional<AgentTask> claim(String userId,String projectId,String runId) {
        if(teamAccess!=null)teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN);
        ValidationRun run=owned(userId,projectId,runId);
        lockRun(run);
        if (!active(run)) return Optional.empty();
        Instant now=Instant.now();
        for(AgentTask task:tasks.findReadyQueuedTasksByRunId(runId)) {
            task.setStatus("running");task.setClaimedAt(now);task.setLeaseUntil(now.plus(Duration.ofMinutes(10)));
            task.setAttemptCount(task.getAttemptCount()+1);
            if(run.getStartedAt()==null){run.setStartedAt(now);run.setStatus("running");}
            event(run,"task.claimed","user",userId,"{\"role\":\""+task.getRole()+"\"}");
            if(audit!=null) audit.record(userId,projectId,"VALIDATION_TASK_CLAIMED","AGENT_TASK",task.getId(),"SUCCEEDED");
            return Optional.of(task);
        }
        return Optional.empty();
    }
    @Transactional public Optional<WorkerTask> claimNextForWorker() {
        return claimNextForWorker(null);
    }
    @Transactional public Optional<WorkerTask> claimNextForWorker(String runId) {
        if (availability != null && availability.isPaused()) return Optional.empty();
        // Match TIMESTAMP precision so a database round trip preserves the attempt fence.
        Instant now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        Instant leaseUntil=now.plus(Duration.ofMinutes(10));
        List<AgentTask> candidates = (runId == null)
                ? tasks.findReadyQueuedTasks()
                : tasks.findReadyQueuedTasksByRunId(runId);
        for(AgentTask task:candidates) {
            ValidationRun run=runs.findById(task.getRunId()).orElseThrow();
            lockRun(run);
            if(!active(run))continue;
            int claimed=tasks.claimIfQueued(task.getId(),now,leaseUntil);
            if(claimed==0)continue;
            task.setStatus("running");task.setClaimedAt(now);task.setLeaseUntil(leaseUntil);task.setAttemptCount(task.getAttemptCount()+1);
            if(run.getStartedAt()==null){run.setStartedAt(now);run.setStatus("running");}
            event(run,"task.claimed","worker",null,"{\"role\":\""+task.getRole()+"\"}");
            return Optional.of(new WorkerTask(run,task));
        }
        return Optional.empty();
    }
    /** Requeues interrupted work only after its durable lease has expired. */
    @Transactional public int recoverExpiredLeases() {
        int recovered=0;
        for(AgentTask task:tasks.findByStatusAndLeaseUntilBefore("running",Instant.now())) {
            ValidationRun run=runs.findById(task.getRunId()).orElseThrow();
            lockRun(run);
            // Completion or another recovery may have committed since the expired-task scan.
            entityManager.refresh(task, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
            if(!"running".equals(task.getStatus()) || task.getLeaseUntil()==null || !task.getLeaseUntil().isBefore(Instant.now())) continue;
            if (!active(run)) continue;
            task.setLeaseUntil(null);task.setErrorCode("worker_interrupted");task.setErrorMessage("Worker lease expired before completion");
            if(task.getAttemptCount()<task.getMaxAttempts()) {
                task.setStatus("queued");event(run,"task.lease_expired","worker",null,"{\"role\":\""+task.getRole()+"\"}");recovered++;
            } else {
                task.setStatus("failed");run.setStatus("failed");run.setCompletedAt(Instant.now());
                event(run,"task.failed","worker",null,"{\"role\":\""+task.getRole()+"\",\"error\":\"worker_interrupted\"}");
            }
        }
        return recovered;
    }
    @Transactional public void complete(String userId,String projectId,String runId,String taskId,Result result,Usage usage) {
        if(teamAccess!=null)teamAccess.requireProject(userId,projectId,TeamPermission.BOARD_RUN);
        completeTask(owned(userId,projectId,runId),taskId,result,usage,"user",userId);
    }
    @Transactional public void completeWorkerTask(WorkerTask item,Result result,Usage usage) {
        ValidationRun run=runs.findById(item.run().getId())
                .filter(value -> value.getProjectId().equals(item.run().getProjectId()))
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation board run not found"));
        lockRun(run);
        AgentTask current = tasks.findByIdForUpdate(item.task().getId()).orElseThrow();
        if (!currentAttempt(current, item)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Worker attempt is no longer current");
        completeTask(run,item.task().getId(),result,usage,"worker",null);
    }
    private void completeTask(ValidationRun run,String taskId,Result result,Usage usage,String actorType,String actorId) {
        lockRun(run);
        if (!active(run)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Validation run is no longer active");
        String runId=run.getId();
        AgentTask task=tasks.findByIdForUpdate(taskId).filter(t->t.getRunId().equals(runId))
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Board task not found"));
        if(!"running".equals(task.getStatus()))throw new ResponseStatusException(HttpStatus.CONFLICT,"Task is not claimed");
        if(result==null||result.summary()==null||result.summary().isBlank())
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Structured task result requires summary");
        String body=write(result);
        RunArtifact artifact=new RunArtifact();
        artifact.setRunId(runId);artifact.setTaskId(taskId);artifact.setArtifactType(task.getRole()+".result");
        artifact.setMediaType("application/json");artifact.setContentJson(body);artifact.setContentHash(hash(body));
        Map<String,Object> provenance=new LinkedHashMap<>();
        provenance.put("agentRole",task.getRole());provenance.put("privateReasoningExposed",false);
        provenance.put("actorType",actorType);provenance.put("actorId",actorId);
        artifact.setProvenanceJson(write(provenance));
        artifacts.save(artifact);persist(run,task,result);
        task.setStatus("completed");task.setLeaseUntil(null);task.setInputTokens(usage.inputTokens());
        task.setOutputTokens(usage.outputTokens());task.setLatencyMs(usage.latencyMs());
        event(run,"task.completed",actorType,actorId,"{\"role\":\""+task.getRole()+"\"}");
        if("user".equals(actorType)&&audit!=null)
            audit.record(actorId,run.getProjectId(),"VALIDATION_TASK_COMPLETED","AGENT_TASK",taskId,"SUCCEEDED");
        List<AgentTask> runTasks = tasks.findByRunIdOrderById(runId);
        if (runTasks.stream().allMatch(t -> "completed".equals(t.getStatus()))) {
            int iteration = runTasks.stream().mapToInt(AgentTask::getIteration).max().orElse(1);
            if (run.getAutonomousGoal() != null && run.getAutonomousMaxIterations() != null
                    && iteration < run.getAutonomousMaxIterations()) {
                enqueueIteration(run, iteration + 1);
                event(run, "board.iteration_queued", actorType, actorId, "{\"iteration\":" + (iteration + 1) + "}");
            } else {
                run.setStatus("completed");run.setCompletedAt(Instant.now());
                event(run,"board.completed",actorType,actorId,"{}");
            }
        }
    }

    private List<Spec> specsFor(ValidationRun run) {
        return run != null && PIPELINE_TRIAD_V1.equals(run.getPipelineVersion()) ? TRIAD_SPECS : SPECS;
    }

    private void enqueueIteration(ValidationRun run, int iteration) {
        List<Spec> activeSpecs = specsFor(run);
        Map<String, AgentTask> created = new HashMap<>();
        for (Spec spec : activeSpecs) {
            AgentTask task = new AgentTask();
            task.setRunId(run.getId()); task.setRole(spec.role()); task.setPhase(spec.phase());
            task.setIteration(iteration); task.setStatus("queued");
            task.setProvider(run.getProvider()); task.setModel(run.getModel());
            tasks.save(task); created.put(spec.role(), task);
        }
        for (Spec spec : activeSpecs) for (String parent : spec.parents())
            dependencies.save(new TaskDependency(created.get(spec.role()).getId(), created.get(parent).getId()));
    }

    @Transactional(readOnly = true)
    public BoardTaskProvider.TaskContext contextFor(WorkerTask item) {
        Map<String, AgentTask> runTasks = new HashMap<>();
        for (AgentTask task : tasks.findByRunIdOrderById(item.run().getId())) runTasks.put(task.getId(), task);
        Set<String> ancestors = new HashSet<>();
        collectAncestors(item.task().getId(), ancestors);
        List<BoardTaskProvider.Conclusion> conclusions = new ArrayList<>();
        for (RunArtifact artifact : artifacts.findByRunIdOrderByCreatedAtAsc(item.run().getId())) {
            AgentTask task = runTasks.get(artifact.getTaskId());
            if (task == null || !"completed".equals(task.getStatus())) continue;
            boolean previousDecision = task.getIteration() == item.task().getIteration() - 1
                    && (Set.of("judge", "experiment_designer").contains(task.getRole())
                        || (PIPELINE_TRIAD_V1.equals(item.run().getPipelineVersion()) && "prosecutor".equals(task.getRole())));
            if (!ancestors.contains(task.getId()) && !previousDecision) continue;
            try {
                Result result = json.readValue(artifact.getContentJson(), Result.class);
                List<String> findings = new ArrayList<>();
                list(result.arguments()).stream().limit(2).forEach(argument -> findings.add(argument.kind() + ": " + clip(argument.statement(), 160)));
                list(result.evidence()).stream().limit(2).forEach(proof -> findings.add("Unverified evidence: " + clip(proof.summary(), 160)));
                list(result.claims()).stream().limit(2).forEach(claim -> findings.add("Claim: " + clip(claim.statement(), 160)));
                conclusions.add(new BoardTaskProvider.Conclusion(task.getRole(), task.getIteration(),
                        clip(result.summary(), 800), findings.stream().limit(6).toList()));
            } catch (JsonProcessingException | IllegalArgumentException failure) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Saved prerequisite result cannot be read", failure);
            }
        }
        List<BoardTaskProvider.ProjectEvidence> existingEvidence = new ArrayList<>();
        if (this.evidence != null) {
            Map<String, Source> sourceMap = new HashMap<>();
            List<Source> projectSources = this.sources != null
                    ? sources.findByProjectIdOrderByCapturedAtDesc(item.run().getProjectId())
                    : List.of();
            if (projectSources != null) {
                for (Source s : projectSources) {
                    if (s != null && s.getId() != null) {
                        sourceMap.putIfAbsent(s.getId(), s);
                    }
                }
            }
            List<Evidence> projectEvidenceList = evidence.findByProjectIdOrderByCapturedAtDesc(item.run().getProjectId());
            if (projectEvidenceList != null) {
                projectEvidenceList.stream()
                        .filter(e -> (e.getStatus() != null && !Set.of("candidate", "unverified").contains(e.getStatus().toLowerCase(Locale.ROOT)))
                                || (e.getSourceId() != null && !e.getSourceId().isBlank()))
                        .limit(8)
                        .forEach(e -> {
                            String sourceUrl = "";
                            if (e.getSourceId() != null && sourceMap.containsKey(e.getSourceId())) {
                                Source s = sourceMap.get(e.getSourceId());
                                if (s != null && s.getUrl() != null) {
                                    sourceUrl = s.getUrl();
                                }
                            }
                            existingEvidence.add(new BoardTaskProvider.ProjectEvidence(
                                    clip(e.getDimension(), 40),
                                    clip(e.getStrength(), 20),
                                    clip(e.getStatus(), 30),
                                    clip(e.getSummary(), 200),
                                    clip(sourceUrl, 300)
                            ));
                        });
            }
        }
        ValidationRun run = item.run();
        return new BoardTaskProvider.TaskContext(run.getAutonomousGoal() == null ? "validate_current_idea" : run.getAutonomousGoal(),
                run.getAutonomousConstraints(), item.task().getIteration(),
                run.getAutonomousMaxIterations() == null ? 1 : run.getAutonomousMaxIterations(), conclusions, existingEvidence);
    }

    private void collectAncestors(String taskId, Set<String> ancestors) {
        for (TaskDependency dependency : dependencies.findByTaskId(taskId))
            if (ancestors.add(dependency.getDependsOnTaskId())) collectAncestors(dependency.getDependsOnTaskId(), ancestors);
    }

    private static String clip(String value, int limit) {
        return value == null ? "" : value.substring(0, Math.min(value.length(), limit));
    }
    @Transactional public void failWorkerTask(WorkerTask item,String code,String message) { ValidationRun run=runs.findById(item.run().getId()).orElseThrow();lockRun(run);if(!active(run))return;AgentTask task=tasks.findByIdForUpdate(item.task().getId()).orElseThrow();if(!currentAttempt(task,item))return;task.setLeaseUntil(null);task.setErrorCode(code);task.setErrorMessage(message);if(task.getAttemptCount()<task.getMaxAttempts()){task.setStatus("queued");event(run,"task.retry_scheduled","worker",null,"{\"role\":\""+task.getRole()+"\",\"error\":\""+code+"\"}");}else{task.setStatus("failed");run.setStatus("failed");run.setCompletedAt(Instant.now());event(run,"task.failed","worker",null,"{\"role\":\""+task.getRole()+"\",\"error\":\""+code+"\"}");}}
    @Transactional(readOnly=true) public Snapshot snapshot(String userId,String projectId,String runId){owned(userId,projectId,runId);return snapshotFor(runId);}
    @Transactional(readOnly=true) public RunSnapshot runSnapshot(String userId,String projectId,String runId){ValidationRun run=owned(userId,projectId,runId);return new RunSnapshot(run,snapshotFor(runId));}
    @Transactional(readOnly=true) public Optional<RunSnapshot> latest(String userId,String projectId){
        if(teamAccess!=null) {
            teamAccess.requireProject(userId,projectId);
            Optional<ValidationRun> found = runs.findFirstByProjectIdOrderByCreatedAtDesc(projectId);
            if (found.isEmpty()) {
                found = runs.findFirstByProjectIdAndPipelineVersionOrderByCreatedAtDesc(projectId,PIPELINE_FULL_V1);
            }
            return found.map(run -> new RunSnapshot(run,snapshotFor(run.getId())));
        }
        Optional<ValidationRun> found = runs.findFirstByProjectIdAndUserIdOrderByCreatedAtDesc(projectId,userId);
        if (found.isEmpty()) {
            found = runs.findFirstByProjectIdAndUserIdAndPipelineVersionOrderByCreatedAtDesc(projectId,userId,PIPELINE_FULL_V1);
        }
        return found.map(run -> new RunSnapshot(run,snapshotFor(run.getId())));
    }
    private Snapshot snapshotFor(String runId){return new Snapshot(tasks.findByRunIdOrderById(runId),artifacts.findByRunIdOrderByCreatedAtAsc(runId),arguments.findByRunIdOrderByCreatedAtAsc(runId));}
    @Transactional public ValidationRun cancel(String userId, String projectId, String runId) {
        if (teamAccess != null) teamAccess.requireProject(userId, projectId, TeamPermission.BOARD_RUN);
        ValidationRun run = owned(userId, projectId, runId);
        lockRun(run);
        if ("completed".equals(run.getStatus()) || "cancelled".equals(run.getStatus())) return run;
        for (AgentTask task : tasks.findByRunIdOrderById(runId)) {
            if (!"completed".equals(task.getStatus())) {
                task.setStatus("cancelled");
                task.setLeaseUntil(null);
                task.setClaimedAt(null);
            }
        }
        run.setStatus("cancelled");
        run.setCancelRequestedAt(Instant.now());
        run.setCompletedAt(Instant.now());
        event(run, "run.cancelled", "user", userId, "{}");
        return run;
    }
    @Transactional public ValidationRun retry(String userId, String projectId, String runId) {
        if (teamAccess != null) teamAccess.requireProject(userId, projectId, TeamPermission.BOARD_RUN);
        ValidationRun run = owned(userId, projectId, runId);
        lockRun(run);
        if (!"failed".equals(run.getStatus()) && !"cancelled".equals(run.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only failed or cancelled runs can be retried");
        }
        if (run.getInputIdea() == null || run.getInputTargetCustomer() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Start a new run to capture its starting inputs");
        }
        if (run.getAttemptCount() >= 2) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Retry limit reached");
        }
        for (AgentTask task : tasks.findByRunIdOrderById(runId)) {
            if (!"completed".equals(task.getStatus())) {
                task.setStatus("queued");
                task.setAttemptCount(0);
                task.setClaimedAt(null);
                task.setLeaseUntil(null);
                task.setErrorCode(null);
                task.setErrorMessage(null);
            }
        }
        run.setAttemptCount(run.getAttemptCount() + 1);
        run.setVersion(run.getVersion() + 1);
        run.setStatus("queued");
        run.setCompletedAt(null);
        run.setCancelRequestedAt(null);
        event(run, "run.retried", "user", userId, "{\"attempt\":" + run.getAttemptCount() + "}");
        return run;
    }
    private static String normalizeText(String value) {
        return value == null ? "" : value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    static String normalizeArgumentKind(String kind) {
        if (kind == null) {
            return "unknown";
        }
        String normalized = kind.trim().toLowerCase(Locale.ROOT);
        if (normalized.isEmpty()) {
            return "unknown";
        }
        if ("attack".equals(normalized)
                || "prosecutor".equals(normalized)
                || "con".equals(normalized)
                || normalized.startsWith("fatal_")) {
            return "attack";
        }
        if ("defense".equals(normalized)
                || "defender".equals(normalized)
                || "pro".equals(normalized)
                || "rebuttal".equals(normalized)) {
            return "defense";
        }
        if ("verdict".equals(normalized)
                || "judge".equals(normalized)
                || "ruling".equals(normalized)) {
            return "verdict";
        }
        return "unknown";
    }

    private void persist(ValidationRun run, AgentTask task, Result result) {
        Map<String, String> claimIds = new HashMap<>();
        for (ClaimInput x : list(result.claims())) {
            Claim c = claims.findByProjectIdAndText(run.getProjectId(), x.statement()).orElseGet(() -> {
                Claim created = new Claim();
                created.setProjectId(run.getProjectId());
                created.setText(x.statement());
                created.setAssumptionType(x.category());
                created.setConfidence(x.confidence());
                created.setStatus("ai_inference");
                return claims.save(created);
            });
            claimIds.put(x.key(), c.getId());
        }

        List<EvidenceInput> evidenceInputs = list(result.evidence());
        if (!evidenceInputs.isEmpty()) {
            Set<String> seenEvidenceSummaries = new HashSet<>();
            List<String> existingSummaries = evidence.findSummariesByProjectId(run.getProjectId());
            if (existingSummaries != null && !existingSummaries.isEmpty()) {
                for (String s : existingSummaries) {
                    String norm = normalizeText(s);
                    if (!norm.isBlank()) seenEvidenceSummaries.add(norm);
                }
            } else {
                List<Evidence> existingEntities = evidence.findByProjectId(run.getProjectId());
                if (existingEntities != null) {
                    for (Evidence e : existingEntities) {
                        String norm = normalizeText(e.getSummary());
                        if (!norm.isBlank()) seenEvidenceSummaries.add(norm);
                    }
                }
            }
            for (EvidenceInput x : evidenceInputs) {
                String norm = normalizeText(x.summary());
                if (norm.isBlank() || seenEvidenceSummaries.contains(norm)) continue;
                seenEvidenceSummaries.add(norm);

                Evidence e = new Evidence();
                e.setProjectId(run.getProjectId());
                e.setClaimId(claimIds.get(x.claimKey()));
                e.setSummary(x.summary());
                e.setDimension(x.dimension());
                e.setStrength(x.strength());
                if (x.sourceUrl() == null || x.sourceUrl().isBlank()) {
                    e.setStatus("candidate");
                } else {
                    Source source = sources.findByProjectIdAndUrl(run.getProjectId(), x.sourceUrl()).orElseGet(() -> {
                        Source created = new Source();
                        created.setProjectId(run.getProjectId());
                        created.setUrl(x.sourceUrl());
                        created.setTitle(x.sourceTitle() == null || x.sourceTitle().isBlank() ? x.sourceUrl() : x.sourceTitle());
                        created.setType(x.sourceType() == null || x.sourceType().isBlank() ? "web" : x.sourceType());
                        created.setStatus("discovered");
                        return sources.save(created);
                    });
                    e.setSourceId(source.getId());
                    e.setStatus("discovered");
                }
                evidence.save(e);
            }
        }

        for (ArgumentInput x : list(result.arguments())) {
            ValidationBoardArgument a = new ValidationBoardArgument();
            a.setRunId(run.getId());
            a.setTaskId(task.getId());
            a.setKind(normalizeArgumentKind(x.kind()));
            a.setStatement(x.statement());
            a.setStatus(x.status());
            a.setEvidenceJson(write(x.evidenceRefs()));
            arguments.save(a);
        }

        List<String> criticalAssumptions = list(result.criticalAssumptions());
        if (!criticalAssumptions.isEmpty()) {
            Set<String> seenHypotheses = new HashSet<>();
            List<String> existingStatements = hypotheses.findStatementsByProjectId(run.getProjectId());
            if (existingStatements != null && !existingStatements.isEmpty()) {
                for (String s : existingStatements) {
                    String norm = normalizeText(s);
                    if (!norm.isBlank()) seenHypotheses.add(norm);
                }
            } else {
                List<Hypothesis> existingHypEntities = hypotheses.findByProjectIdOrderByCreatedAtAsc(run.getProjectId());
                if (existingHypEntities != null) {
                    for (Hypothesis h : existingHypEntities) {
                        String norm = normalizeText(h.getStatement());
                        if (!norm.isBlank()) seenHypotheses.add(norm);
                    }
                }
            }
            for (String x : criticalAssumptions) {
                String norm = normalizeText(x);
                if (norm.isBlank() || seenHypotheses.contains(norm)) continue;
                seenHypotheses.add(norm);

                Hypothesis h = new Hypothesis();
                h.setProjectId(run.getProjectId());
                h.setCategory("risk");
                h.setStatement(x);
                h.setUnresolvedQuestion("What real-world evidence would invalidate this?");
                h.setStatus("untested");
                hypotheses.save(h);
            }
        }

        List<ExperimentInput> experimentInputs = list(result.experiments());
        boolean shouldPersistExperiments = "experiment_designer".equals(task.getRole())
                || (PIPELINE_TRIAD_V1.equals(run.getPipelineVersion()) && "prosecutor".equals(task.getRole()));
        if (shouldPersistExperiments && !experimentInputs.isEmpty()) {
            Set<String> seenExperiments = new HashSet<>();
            List<Object[]> existingMethodHypRows = experiments.findMethodAndHypothesisByProjectId(run.getProjectId());
            if (existingMethodHypRows != null && !existingMethodHypRows.isEmpty()) {
                for (Object[] row : existingMethodHypRows) {
                    if (row != null && row.length >= 2) {
                        String key = normalizeText(row[0] == null ? null : row[0].toString()) + "::"
                                + normalizeText(row[1] == null ? null : row[1].toString());
                        if (!"::".equals(key)) seenExperiments.add(key);
                    }
                }
            } else {
                List<Experiment> existingExpEntities = experiments.findByProjectIdOrderByCreatedAtDesc(run.getProjectId());
                if (existingExpEntities != null) {
                    for (Experiment ex : existingExpEntities) {
                        String key = normalizeText(ex.getMethod()) + "::" + normalizeText(ex.getHypothesis());
                        if (!"::".equals(key)) seenExperiments.add(key);
                    }
                }
            }
            int savedExperiments = 0;
            for (ExperimentInput x : experimentInputs) {
                if (savedExperiments >= 10) break;
                String normMethod = normalizeText(x.method());
                String normHypothesis = normalizeText(x.hypothesis());
                String expKey = normMethod + "::" + normHypothesis;
                if ("::".equals(expKey) || seenExperiments.contains(expKey)) continue;
                seenExperiments.add(expKey);

                Experiment e = new Experiment();
                e.setProjectId(run.getProjectId());
                e.setType(x.type());
                e.setHypothesis(x.hypothesis());
                e.setMethod(x.method());
                e.setAudience(x.audience());
                e.setExpectedOutcome(x.successCriteria());
                e.setTargetMetricLabel(x.metricLabel());
                e.setTargetMetricValue(x.successCriteria());
                experiments.save(e);
                savedExperiments++;
            }
        }
    }
    private boolean ready(AgentTask task){return dependencies.findByTaskId(task.getId()).stream().map(TaskDependency::getDependsOnTaskId).map(tasks::findById).allMatch(t->t.isPresent()&&"completed".equals(t.get().getStatus()));}
    private ValidationRun owned(String user,String project,String run){
        if(teamAccess!=null) {
            teamAccess.requireProject(user,project);
            return runs.findById(run).filter(item -> item.getProjectId().equals(project))
                    .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation board run not found"));
        }
        return runs.findByIdAndUserIdAndProjectId(run,user,project).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Validation board run not found"));
    }
    private void event(ValidationRun run,String type,String actor,String actorId,String payload){RunEvent e=new RunEvent();e.setRunId(run.getId());e.setEventType(type);e.setActorType(actor);e.setActorId(actorId);e.setPayloadJson(payload);events.save(e);} private String write(Object x){try{return json.writeValueAsString(x);}catch(JsonProcessingException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid structured response");}} private static String hash(String x){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(x.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}} private static <T>List<T> list(List<T>x){return x==null?List.of():x;}
    private record Spec(String role,String phase,List<String> parents){} public record Usage(long inputTokens,long outputTokens,long latencyMs){} public record ClaimInput(String key,String statement,String category,int confidence){} public record EvidenceInput(String claimKey,String summary,String dimension,String strength,String sourceTitle,String sourceUrl,String sourceType){} public record ArgumentInput(String kind,String statement,String status,List<String> evidenceRefs){} public record ExperimentInput(String type,String hypothesis,String method,String audience,String metricLabel,String successCriteria){} public record Result(String summary,List<ClaimInput> claims,List<EvidenceInput> evidence,List<ArgumentInput> arguments,List<String> criticalAssumptions,List<ExperimentInput> experiments){} public record Snapshot(List<AgentTask> tasks,List<RunArtifact> artifacts,List<ValidationBoardArgument> arguments){} public record RunSnapshot(ValidationRun run,Snapshot snapshot){} public record WorkerTask(ValidationRun run,AgentTask task,int attemptCount,Instant claimedAt) {
        public WorkerTask(ValidationRun run, AgentTask task) { this(run,task,task.getAttemptCount(),task.getClaimedAt()); }
    }
    private boolean currentAttempt(AgentTask current, WorkerTask item) {
        return "running".equals(current.getStatus()) && current.getRunId().equals(item.run().getId())
                && current.getAttemptCount() == item.attemptCount() && Objects.equals(current.getClaimedAt(), item.claimedAt());
    }
    private void lockRun(ValidationRun run) {
        if (entityManager != null) entityManager.refresh(run, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
    }
    private static boolean active(ValidationRun run) {
        return "queued".equals(run.getStatus()) || "running".equals(run.getStatus());
    }
}
