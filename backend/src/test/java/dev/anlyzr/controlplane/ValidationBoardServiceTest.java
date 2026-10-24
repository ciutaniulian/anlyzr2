package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.*;
import dev.anlyzr.domain.hypothesis.*;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.config.SharedRateLimiter;
import org.junit.jupiter.api.Test;
import java.util.Optional;
import java.util.List;
import java.lang.reflect.Field;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ValidationBoardServiceTest {
    @Test void workerCompletionDoesNotAttributeRunInitiatorToWorkerOrWriteHumanAudit() throws Exception {
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        RunEventRepository events = mock(RunEventRepository.class);
        var audit = mock(dev.anlyzr.api.audit.OperationalAuditService.class);
        ValidationRun run = run("run", "project", "initiator");
        AgentTask task = task("task", "run", "problem_investigator");
        task.setStatus("running");
        when(runs.findById("run")).thenReturn(Optional.of(run));
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task));
        when(tasks.findByRunIdOrderById("run")).thenReturn(List.of(task));
        ValidationBoardService service = new ValidationBoardService(mock(ProjectRepository.class), runs, tasks,
                mock(TaskDependencyRepository.class), artifacts, mock(ValidationBoardArgumentRepository.class), events,
                mock(ClaimRepository.class), mock(EvidenceRepository.class), mock(SourceRepository.class),
                mock(HypothesisRepository.class), mock(ExperimentRepository.class), new ObjectMapper(), null, null, null, audit);
        service.completeWorkerTask(new ValidationBoardService.WorkerTask(run, task),
                new ValidationBoardService.Result("Worker result", null, null, null, null, null),
                new ValidationBoardService.Usage(10, 20, 30));
        var recorded = org.mockito.ArgumentCaptor.forClass(RunEvent.class);
        verify(events, times(2)).save(recorded.capture());
        assertThat(recorded.getAllValues()).allSatisfy(event -> {
            assertThat(event.getActorType()).isEqualTo("worker");
            assertThat(event.getActorId()).isNull();
        });
        var artifact = org.mockito.ArgumentCaptor.forClass(RunArtifact.class);
        verify(artifacts).save(artifact.capture());
        var provenance = new ObjectMapper().readTree(artifact.getValue().getProvenanceJson());
        assertThat(provenance.path("actorType").asText()).isEqualTo("worker");
        assertThat(provenance.path("actorId").isNull()).isTrue();
        verifyNoInteractions(audit);
    }
    @Test void directStartsShareAWorkspaceLimitBeforeAnyAdditionalBoardIsQueued() {
        ProjectRepository projects = mock(ProjectRepository.class);
        TeamAccessService access = mock(TeamAccessService.class);
        SharedRateLimiter limiter = mock(SharedRateLimiter.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        Project project = mock(Project.class);
        when(project.getUserId()).thenReturn("owner");
        when(access.requireProject(anyString(), eq("project"), eq(dev.anlyzr.api.team.TeamPermission.BOARD_RUN))).thenReturn(project);
        when(runs.findByUserIdAndIdempotencyKey(anyString(), anyString())).thenReturn(Optional.empty());
        when(runs.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
        when(tasks.save(any())).thenAnswer(i -> i.getArgument(0));
        when(limiter.consume("board-workspace:owner", 3)).thenReturn(
                new SharedRateLimiter.Decision(true, 0),
                new SharedRateLimiter.Decision(true, 0),
                new SharedRateLimiter.Decision(true, 0),
                new SharedRateLimiter.Decision(false, 20));
        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks,
                mock(TaskDependencyRepository.class), mock(RunArtifactRepository.class),
                mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), mock(EvidenceRepository.class), mock(SourceRepository.class),
                mock(HypothesisRepository.class), mock(ExperimentRepository.class), new ObjectMapper(),
                access, mock(BoardRunAvailability.class), limiter);

        for (int i = 0; i < 3; i++) service.start("member", "project", "key-" + i, null, null);
        org.assertj.core.api.Assertions.assertThatThrownBy(
                () -> service.start("member", "project", "key-3", null, null))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class)
                .hasMessageContaining("429 TOO_MANY_REQUESTS");
        verify(runs, times(3)).saveAndFlush(any());
        verify(tasks, times(30)).save(any());
    }
    @Test void createsTenIndependentInvestigativeAndAdversarialTasks() {
        ProjectRepository projects=mock(ProjectRepository.class); ValidationRunRepository runs=mock(ValidationRunRepository.class); AgentTaskRepository tasks=mock(AgentTaskRepository.class); TaskDependencyRepository dependencies=mock(TaskDependencyRepository.class);
        when(projects.existsByIdAndUserId("project","user")).thenReturn(true); when(runs.findByUserIdAndIdempotencyKey("user","key")).thenReturn(Optional.empty()); when(runs.saveAndFlush(any())).thenAnswer(i->i.getArgument(0)); when(tasks.save(any())).thenAnswer(i->i.getArgument(0));
        ValidationBoardService service=new ValidationBoardService(projects,runs,tasks,dependencies,mock(RunArtifactRepository.class),mock(ValidationBoardArgumentRepository.class),mock(RunEventRepository.class),mock(ClaimRepository.class),mock(EvidenceRepository.class),mock(SourceRepository.class),mock(HypothesisRepository.class),mock(ExperimentRepository.class),new ObjectMapper());
        ValidationRun run=service.start("user","project","key",null,null);
        assertThat(run.getPipelineVersion()).isEqualTo("validation-board-v1"); verify(tasks,times(10)).save(any()); verify(dependencies,atLeast(9)).save(any());
    }

    @Test void claimLeasesOnlyEligibleTaskAndCompletionPersistsStructuredArtifact() {
        ProjectRepository projects=mock(ProjectRepository.class); ValidationRunRepository runs=mock(ValidationRunRepository.class); AgentTaskRepository tasks=mock(AgentTaskRepository.class); TaskDependencyRepository dependencies=mock(TaskDependencyRepository.class); RunArtifactRepository artifacts=mock(RunArtifactRepository.class);
        ValidationRun run=run("run","project","user"); AgentTask task=task("task","run","problem_investigator");
        when(tasks.findByStatusOrderById("queued")).thenReturn(List.of(task)); when(tasks.claimIfQueued(anyString(), any(), any())).thenReturn(1); when(dependencies.findByTaskId("task")).thenReturn(List.of()); when(runs.findById("run")).thenReturn(Optional.of(run)); when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task)); when(runs.findByIdAndUserIdAndProjectId("run","user","project")).thenReturn(Optional.of(run)); when(tasks.findByRunIdOrderById("run")).thenReturn(List.of(task));
        ValidationBoardService service=service(projects,runs,tasks,dependencies,artifacts);
        assertThat(service.claimNextForWorker()).isPresent(); assertThat(task.getStatus()).isEqualTo("running");
        service.complete("user","project","run","task",new ValidationBoardService.Result("Problem remains unproven",List.of(),List.of(),List.of(),List.of(),List.of()),new ValidationBoardService.Usage(11,7,33));
        assertThat(task.getStatus()).isEqualTo("completed"); assertThat(run.getStatus()).isEqualTo("completed"); verify(artifacts).save(argThat(a -> a.getContentJson().contains("Problem remains unproven")));
    }

    @Test void exhaustedProviderFailureMakesRunObservableInsteadOfSilentlyDroppingIt() {
        ValidationRunRepository runs=mock(ValidationRunRepository.class); AgentTaskRepository tasks=mock(AgentTaskRepository.class); AgentTask task=task("task","run","market_investigator"); task.setAttemptCount(2); task.setStatus("running"); ValidationRun run=run("run","project","user");
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task)); when(runs.findById("run")).thenReturn(Optional.of(run));
        ValidationBoardService service=service(mock(ProjectRepository.class),runs,tasks,mock(TaskDependencyRepository.class),mock(RunArtifactRepository.class));
        service.failWorkerTask(new ValidationBoardService.WorkerTask(run,task),"provider_timeout","Timed out");
        assertThat(task.getStatus()).isEqualTo("failed"); assertThat(task.getErrorCode()).isEqualTo("provider_timeout"); assertThat(run.getStatus()).isEqualTo("failed");
    }

    @Test void expiredWorkerLeaseIsRetriedDurablyInsteadOfLeavingTheRunStuck() {
        ValidationRunRepository runs=mock(ValidationRunRepository.class); AgentTaskRepository tasks=mock(AgentTaskRepository.class); AgentTask task=task("task","run","market_investigator"); task.setStatus("running"); task.setAttemptCount(1); task.setLeaseUntil(java.time.Instant.now().minusSeconds(1)); ValidationRun run=run("run","project","user");
        when(tasks.findByStatusAndLeaseUntilBefore(eq("running"),any())).thenReturn(List.of(task)); when(runs.findById("run")).thenReturn(Optional.of(run));
        ValidationBoardService service=service(mock(ProjectRepository.class),runs,tasks,mock(TaskDependencyRepository.class),mock(RunArtifactRepository.class));
        var entityManager=mock(jakarta.persistence.EntityManager.class);
        set(service,"entityManager",entityManager);
        assertThat(service.recoverExpiredLeases()).isEqualTo(1); assertThat(task.getStatus()).isEqualTo("queued"); assertThat(task.getErrorCode()).isEqualTo("worker_interrupted");
        verify(entityManager).refresh(task,jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
    }

    @Test void taskFailingBelowMaxAttemptsRequeuesForRetry() {
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        AgentTask task = task("task", "run", "problem_investigator");
        task.setAttemptCount(1);
        task.setMaxAttempts(2);
        task.setStatus("running");
        ValidationRun run = run("run", "project", "user");
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task));
        when(runs.findById("run")).thenReturn(Optional.of(run));
        ValidationBoardService service = service(mock(ProjectRepository.class), runs, tasks, mock(TaskDependencyRepository.class), mock(RunArtifactRepository.class));

        service.failWorkerTask(new ValidationBoardService.WorkerTask(run, task), "temporary_error", "Network blip");

        assertThat(task.getStatus()).isEqualTo("queued");
        assertThat(task.getErrorCode()).isEqualTo("temporary_error");
        assertThat(task.getErrorMessage()).isEqualTo("Network blip");
        assertThat(run.getStatus()).isEqualTo("queued");
    }

    private static ValidationBoardService service(ProjectRepository projects,ValidationRunRepository runs,AgentTaskRepository tasks,TaskDependencyRepository dependencies,RunArtifactRepository artifacts){return new ValidationBoardService(projects,runs,tasks,dependencies,artifacts,mock(ValidationBoardArgumentRepository.class),mock(RunEventRepository.class),mock(ClaimRepository.class),mock(EvidenceRepository.class),mock(SourceRepository.class),mock(HypothesisRepository.class),mock(ExperimentRepository.class),new ObjectMapper());}
    private static ValidationRun run(String id,String project,String user){ValidationRun value=new ValidationRun();value.setProjectId(project);value.setUserId(user);value.setStatus("queued");value.setPipelineVersion("validation-board-v1");value.setIdempotencyKey("key");set(value,"id",id);return value;}
    private static AgentTask task(String id,String run,String role){AgentTask value=new AgentTask();value.setRunId(run);value.setRole(role);value.setStatus("queued");set(value,"id",id);return value;}
    private static void set(Object target,String field,Object value){try{Field f=target.getClass().getDeclaredField(field);f.setAccessible(true);f.set(target,value);}catch(ReflectiveOperationException e){throw new AssertionError(e);}}
}
