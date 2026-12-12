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

    @Test void quickTriadCreatesThreeTasksAndProsecutorPersistsExperimentsUponStageTwoCompletion() {
        ProjectRepository projects = mock(ProjectRepository.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        ExperimentRepository experiments = mock(ExperimentRepository.class);
        when(projects.existsByIdAndUserId("project", "user")).thenReturn(true);
        when(runs.findByUserIdAndIdempotencyKey("user", "triad-key")).thenReturn(Optional.empty());
        when(runs.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
        List<AgentTask> savedTasks = new java.util.ArrayList<>();
        when(tasks.save(any())).thenAnswer(i -> {
            AgentTask t = i.getArgument(0);
            set(t, "id", "task-" + t.getRole());
            savedTasks.add(t);
            return t;
        });

        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks, dependencies, artifacts,
                mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), mock(EvidenceRepository.class), mock(SourceRepository.class),
                mock(HypothesisRepository.class), experiments, new ObjectMapper());

        ValidationRun run = service.start("user", "project", "triad-key", "local", null, "quick_triad");
        set(run, "id", "run-triad");
        assertThat(run.getPipelineVersion()).isEqualTo("validation-board-triad-v1");
        assertThat(savedTasks).extracting(AgentTask::getRole)
                .containsExactly("problem_investigator", "distribution_investigator", "prosecutor");
        verify(dependencies, times(2)).save(any());

        when(runs.findByIdAndUserIdAndProjectId("run-triad", "user", "project")).thenReturn(Optional.of(run));
        when(runs.findById("run-triad")).thenReturn(Optional.of(run));
        when(tasks.findByRunIdOrderById("run-triad")).thenReturn(savedTasks);
        for (AgentTask t : savedTasks) {
            t.setRunId("run-triad");
            t.setStatus("running");
            when(tasks.findByIdForUpdate(t.getId())).thenReturn(Optional.of(t));
        }

        service.complete("user", "project", "run-triad", "task-problem_investigator",
                new ValidationBoardService.Result("Problem summary", List.of(), List.of(), List.of(), List.of(), List.of()),
                new ValidationBoardService.Usage(10, 10, 10));
        assertThat(run.getStatus()).isNotEqualTo("completed");

        service.complete("user", "project", "run-triad", "task-distribution_investigator",
                new ValidationBoardService.Result("Distribution summary", List.of(), List.of(), List.of(), List.of(), List.of()),
                new ValidationBoardService.Usage(10, 10, 10));
        assertThat(run.getStatus()).isNotEqualTo("completed");

        service.complete("user", "project", "run-triad", "task-prosecutor",
                new ValidationBoardService.Result(
                        "Prosecutor synthesis",
                        List.of(),
                        List.of(),
                        List.of(new ValidationBoardService.ArgumentInput("attack", "Fatal CAC risk", "open", List.of())),
                        List.of("Buyers will switch without integration friction"),
                        List.of(new ValidationBoardService.ExperimentInput("smoke_test", "10% conversion", "Landing page smoke test", "CTOs", "conversion", ">= 10%"))
                ),
                new ValidationBoardService.Usage(20, 30, 15));

        assertThat(run.getStatus()).isEqualTo("completed");
        verify(experiments, times(1)).save(any(Experiment.class));
    }

    @Test void claimLeasesOnlyEligibleTaskAndCompletionPersistsStructuredArtifact() {
        ProjectRepository projects=mock(ProjectRepository.class); ValidationRunRepository runs=mock(ValidationRunRepository.class); AgentTaskRepository tasks=mock(AgentTaskRepository.class); TaskDependencyRepository dependencies=mock(TaskDependencyRepository.class); RunArtifactRepository artifacts=mock(RunArtifactRepository.class);
        ValidationRun run=run("run","project","user"); AgentTask task=task("task","run","problem_investigator");
        when(tasks.findReadyQueuedTasks()).thenReturn(List.of(task)); when(tasks.findReadyQueuedTasksByRunId(anyString())).thenReturn(List.of(task)); when(tasks.findByStatusOrderById("queued")).thenReturn(List.of(task)); when(tasks.claimIfQueued(anyString(), any(), any())).thenReturn(1); when(dependencies.findByTaskId("task")).thenReturn(List.of()); when(runs.findById("run")).thenReturn(Optional.of(run)); when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task)); when(runs.findByIdAndUserIdAndProjectId("run","user","project")).thenReturn(Optional.of(run)); when(tasks.findByRunIdOrderById("run")).thenReturn(List.of(task));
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

    @Test
    void contextForExpandsFindingsAndInjectsSourcedProjectEvidence() throws Exception {
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        EvidenceRepository evidenceRepo = mock(EvidenceRepository.class);
        SourceRepository sourceRepo = mock(SourceRepository.class);

        ValidationRun run = run("run-1", "proj-1", "user-1");
        AgentTask parentTask = task("task-parent", "run-1", "problem_investigator");
        parentTask.setStatus("completed");
        AgentTask currentTask = task("task-current", "run-1", "prosecutor");
        currentTask.setStatus("running");

        when(tasks.findByRunIdOrderById("run-1")).thenReturn(List.of(parentTask, currentTask));
        when(dependencies.findByTaskId("task-current")).thenReturn(List.of(new TaskDependency("task-current", "task-parent")));
        when(dependencies.findByTaskId("task-parent")).thenReturn(List.of());

        ValidationBoardService.Result artifactResult = new ValidationBoardService.Result(
                "Parent summary",
                List.of(
                        new ValidationBoardService.ClaimInput("c1", "Claim 1", "market", 90),
                        new ValidationBoardService.ClaimInput("c2", "Claim 2", "market", 80),
                        new ValidationBoardService.ClaimInput("c3", "Claim 3", "market", 70)
                ),
                List.of(
                        new ValidationBoardService.EvidenceInput("c1", "Evidence 1", "pain", "high", "S1", "https://s1.test", "web"),
                        new ValidationBoardService.EvidenceInput("c2", "Evidence 2", "pain", "high", "S2", "https://s2.test", "web"),
                        new ValidationBoardService.EvidenceInput("c3", "Evidence 3", "pain", "high", "S3", "https://s3.test", "web")
                ),
                List.of(
                        new ValidationBoardService.ArgumentInput("pro", "Argument 1", "supported", List.of("c1")),
                        new ValidationBoardService.ArgumentInput("pro", "Argument 2", "supported", List.of("c2")),
                        new ValidationBoardService.ArgumentInput("con", "Argument 3", "disputed", List.of("c3"))
                ),
                List.of(),
                List.of()
        );

        RunArtifact artifact = new RunArtifact();
        artifact.setRunId("run-1");
        artifact.setTaskId("task-parent");
        artifact.setContentJson(new ObjectMapper().writeValueAsString(artifactResult));
        when(artifacts.findByRunIdOrderByCreatedAtAsc("run-1")).thenReturn(List.of(artifact));

        Source s1 = new Source();
        set(s1, "id", "src-1");
        s1.setUrl("https://verified-source.com/doc");

        Source s2 = new Source();
        set(s2, "id", "src-2");
        s2.setUrl("https://candidate-source.com/report");

        when(sourceRepo.findByProjectIdOrderByCapturedAtDesc("proj-1")).thenReturn(List.of(s1, s2));

        Evidence ev1 = new Evidence();
        ev1.setProjectId("proj-1");
        ev1.setDimension("market");
        ev1.setStrength("high");
        ev1.setStatus("verified");
        ev1.setSummary("Verified market data from industry report");
        ev1.setSourceId("src-1");

        Evidence ev2 = new Evidence();
        ev2.setProjectId("proj-1");
        ev2.setDimension("pricing");
        ev2.setStrength("medium");
        ev2.setStatus("candidate");
        ev2.setSummary("Candidate pricing data with valid source");
        ev2.setSourceId("src-2");

        Evidence ev3 = new Evidence();
        ev3.setProjectId("proj-1");
        ev3.setDimension("competition");
        ev3.setStrength("low");
        ev3.setStatus("candidate");
        ev3.setSummary("Candidate without source");
        ev3.setSourceId(null);

        Evidence ev4 = new Evidence();
        ev4.setProjectId("proj-1");
        ev4.setDimension("icp");
        ev4.setStrength("low");
        ev4.setStatus("unverified");
        ev4.setSummary("Unverified without source");
        ev4.setSourceId("");

        Evidence ev5 = new Evidence();
        ev5.setProjectId("proj-1");
        ev5.setDimension("retention");
        ev5.setStrength("strong");
        ev5.setStatus("discovered");
        ev5.setSummary("Discovered evidence without source link");
        ev5.setSourceId(null);

        when(evidenceRepo.findByProjectIdOrderByCapturedAtDesc("proj-1")).thenReturn(List.of(ev1, ev2, ev3, ev4, ev5));

        ValidationBoardService service = new ValidationBoardService(mock(ProjectRepository.class), runs, tasks,
                dependencies, artifacts, mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), evidenceRepo, sourceRepo,
                mock(HypothesisRepository.class), mock(ExperimentRepository.class), new ObjectMapper());

        var workerTask = new ValidationBoardService.WorkerTask(run, currentTask);
        BoardTaskProvider.TaskContext context = service.contextFor(workerTask);

        assertThat(context.priorConclusions()).hasSize(1);
        BoardTaskProvider.Conclusion conclusion = context.priorConclusions().get(0);
        assertThat(conclusion.role()).isEqualTo("problem_investigator");
        assertThat(conclusion.findings()).hasSize(6);
        assertThat(conclusion.findings()).containsExactly(
                "pro: Argument 1",
                "pro: Argument 2",
                "Unverified evidence: Evidence 1",
                "Unverified evidence: Evidence 2",
                "Claim: Claim 1",
                "Claim: Claim 2"
        );

        assertThat(context.projectEvidence()).hasSize(3);

        BoardTaskProvider.ProjectEvidence pe1 = context.projectEvidence().get(0);
        assertThat(pe1.dimension()).isEqualTo("market");
        assertThat(pe1.strength()).isEqualTo("high");
        assertThat(pe1.status()).isEqualTo("verified");
        assertThat(pe1.summary()).isEqualTo("Verified market data from industry report");
        assertThat(pe1.sourceUrl()).isEqualTo("https://verified-source.com/doc");

        BoardTaskProvider.ProjectEvidence pe2 = context.projectEvidence().get(1);
        assertThat(pe2.dimension()).isEqualTo("pricing");
        assertThat(pe2.strength()).isEqualTo("medium");
        assertThat(pe2.status()).isEqualTo("candidate");
        assertThat(pe2.summary()).isEqualTo("Candidate pricing data with valid source");
        assertThat(pe2.sourceUrl()).isEqualTo("https://candidate-source.com/report");

        BoardTaskProvider.ProjectEvidence pe3 = context.projectEvidence().get(2);
        assertThat(pe3.dimension()).isEqualTo("retention");
        assertThat(pe3.strength()).isEqualTo("strong");
        assertThat(pe3.status()).isEqualTo("discovered");
        assertThat(pe3.summary()).isEqualTo("Discovered evidence without source link");
        assertThat(pe3.sourceUrl()).isEmpty();
    }

    @Test void persistDeduplicatesEvidenceHypothesesAndExperiments() {
        ProjectRepository projects = mock(ProjectRepository.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        EvidenceRepository evidence = mock(EvidenceRepository.class);
        HypothesisRepository hypotheses = mock(HypothesisRepository.class);
        ExperimentRepository experiments = mock(ExperimentRepository.class);

        ValidationRun run = run("run", "project", "user");
        AgentTask task = task("task", "run", "experiment_designer");
        task.setStatus("running");
        task.setAttemptCount(1);
        when(runs.findByIdAndUserIdAndProjectId("run", "user", "project")).thenReturn(Optional.of(run));
        when(runs.findById("run")).thenReturn(Optional.of(run));
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task));

        when(evidence.findByProjectId("project")).thenReturn(List.of());
        when(hypotheses.findByProjectIdOrderByCreatedAtAsc("project")).thenReturn(List.of());
        when(experiments.findByProjectIdOrderByCreatedAtDesc("project")).thenReturn(List.of());

        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks, dependencies, artifacts,
                mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), evidence, mock(SourceRepository.class),
                hypotheses, experiments, new ObjectMapper());

        ValidationBoardService.Result resultWithDuplicates = new ValidationBoardService.Result(
                "Summary",
                List.of(),
                List.of(
                        new ValidationBoardService.EvidenceInput(null, "Customers struggle with onboarding", "demand", "strong", null, null, null),
                        new ValidationBoardService.EvidenceInput(null, "  customers   struggle with ONBOARDING  ", "demand", "strong", null, null, null),
                        new ValidationBoardService.EvidenceInput(null, "Another distinct evidence", "demand", "medium", null, null, null)
                ),
                List.of(),
                List.of(
                        "Early adopters will pay upfront",
                        "  early adopters will pay upfront  ",
                        "Distinct assumption"
                ),
                List.of(
                        new ValidationBoardService.ExperimentInput("smoke_test", "hyp1", "landing page signups", "founders", "conversions", ">5%"),
                        new ValidationBoardService.ExperimentInput("smoke_test", "hyp1", "  landing page   signups  ", "founders", "conversions", ">5%"),
                        new ValidationBoardService.ExperimentInput("interview", "hyp2", "customer interviews", "founders", "interviews", "10")
                )
        );

        service.complete("user", "project", "run", "task", resultWithDuplicates, new ValidationBoardService.Usage(10, 20, 30));

        verify(evidence, times(2)).save(any(Evidence.class));
        verify(hypotheses, times(2)).save(any(Hypothesis.class));
        verify(experiments, times(2)).save(any(Experiment.class));
    }

    @Test void persistSkipsItemsAlreadyPersistedInProject() {
        ProjectRepository projects = mock(ProjectRepository.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        EvidenceRepository evidence = mock(EvidenceRepository.class);
        HypothesisRepository hypotheses = mock(HypothesisRepository.class);
        ExperimentRepository experiments = mock(ExperimentRepository.class);

        ValidationRun run = run("run", "project", "user");
        AgentTask task = task("task", "run", "experiment_designer");
        task.setStatus("running");
        task.setAttemptCount(1);
        when(runs.findByIdAndUserIdAndProjectId("run", "user", "project")).thenReturn(Optional.of(run));
        when(runs.findById("run")).thenReturn(Optional.of(run));
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task));

        Evidence existingEv = new Evidence();
        existingEv.setSummary("Existing customer evidence");
        when(evidence.findByProjectId("project")).thenReturn(List.of(existingEv));

        Hypothesis existingHyp = new Hypothesis();
        existingHyp.setStatement("Existing critical hypothesis");
        when(hypotheses.findByProjectIdOrderByCreatedAtAsc("project")).thenReturn(List.of(existingHyp));

        Experiment existingExp = new Experiment();
        existingExp.setMethod("Existing landing page method");
        existingExp.setHypothesis("Existing hypothesis ref");
        when(experiments.findByProjectIdOrderByCreatedAtDesc("project")).thenReturn(List.of(existingExp));

        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks, dependencies, artifacts,
                mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), evidence, mock(SourceRepository.class),
                hypotheses, experiments, new ObjectMapper());

        ValidationBoardService.Result result = new ValidationBoardService.Result(
                "Summary",
                List.of(),
                List.of(new ValidationBoardService.EvidenceInput(null, "  existing customer   evidence  ", "demand", "strong", null, null, null)),
                List.of(),
                List.of("  EXISTING CRITICAL HYPOTHESIS  "),
                List.of(new ValidationBoardService.ExperimentInput("smoke_test", " existing hypothesis ref ", "  existing landing page method  ", null, null, null))
        );

        service.complete("user", "project", "run", "task", result, new ValidationBoardService.Usage(10, 20, 30));

        verify(evidence, never()).save(any(Evidence.class));
        verify(hypotheses, never()).save(any(Hypothesis.class));
        verify(experiments, never()).save(any(Experiment.class));
    }

    @Test
    void persistIgnoresExperimentsForNonExperimentDesignerAndCapsAtTenPerRun() {
        ProjectRepository projects = mock(ProjectRepository.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        EvidenceRepository evidence = mock(EvidenceRepository.class);
        HypothesisRepository hypotheses = mock(HypothesisRepository.class);
        ExperimentRepository experiments = mock(ExperimentRepository.class);

        ValidationRun run = run("run", "project", "user");
        AgentTask investigatorTask = task("task-inv", "run", "problem_investigator");
        investigatorTask.setStatus("running");
        investigatorTask.setAttemptCount(1);
        when(runs.findByIdAndUserIdAndProjectId("run", "user", "project")).thenReturn(Optional.of(run));
        when(runs.findById("run")).thenReturn(Optional.of(run));
        when(tasks.findByIdForUpdate("task-inv")).thenReturn(Optional.of(investigatorTask));
        when(evidence.findByProjectId("project")).thenReturn(List.of());
        when(hypotheses.findByProjectIdOrderByCreatedAtAsc("project")).thenReturn(List.of());
        when(experiments.findByProjectIdOrderByCreatedAtDesc("project")).thenReturn(List.of());

        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks, dependencies, artifacts,
                mock(ValidationBoardArgumentRepository.class), mock(RunEventRepository.class),
                mock(ClaimRepository.class), evidence, mock(SourceRepository.class),
                hypotheses, experiments, new ObjectMapper());

        List<ValidationBoardService.ExperimentInput> thirteenExperiments = java.util.stream.IntStream.rangeClosed(1, 13)
                .mapToObj(i -> new ValidationBoardService.ExperimentInput(
                        "smoke_test", "hyp-" + i, "method-" + i, "founders", "signups", ">5%"))
                .toList();

        service.complete("user", "project", "run", "task-inv",
                new ValidationBoardService.Result("Summary", List.of(), List.of(), List.of(), List.of(), thirteenExperiments),
                new ValidationBoardService.Usage(10, 20, 30));

        verify(experiments, never()).save(any(Experiment.class));

        ValidationRun run2 = run("run2", "project", "user");
        AgentTask designerTask = task("task-des", "run2", "experiment_designer");
        designerTask.setStatus("running");
        designerTask.setAttemptCount(1);
        when(runs.findByIdAndUserIdAndProjectId("run2", "user", "project")).thenReturn(Optional.of(run2));
        when(runs.findById("run2")).thenReturn(Optional.of(run2));
        when(tasks.findByIdForUpdate("task-des")).thenReturn(Optional.of(designerTask));

        service.complete("user", "project", "run2", "task-des",
                new ValidationBoardService.Result("Summary", List.of(), List.of(), List.of(), List.of(), thirteenExperiments),
                new ValidationBoardService.Usage(10, 20, 30));

        verify(experiments, times(10)).save(any(Experiment.class));
    }

    @Test
    void normalizeArgumentKindMapsCanonicalAliasesPrefixesAndFallbacks() {
        assertThat(ValidationBoardService.normalizeArgumentKind("attack")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("defense")).isEqualTo("defense");
        assertThat(ValidationBoardService.normalizeArgumentKind("verdict")).isEqualTo("verdict");
        assertThat(ValidationBoardService.normalizeArgumentKind("unknown")).isEqualTo("unknown");

        assertThat(ValidationBoardService.normalizeArgumentKind("prosecutor")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("con")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("fatal_risk")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("fatal_flaw")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("fatal_")).isEqualTo("attack");

        assertThat(ValidationBoardService.normalizeArgumentKind("defender")).isEqualTo("defense");
        assertThat(ValidationBoardService.normalizeArgumentKind("pro")).isEqualTo("defense");
        assertThat(ValidationBoardService.normalizeArgumentKind("rebuttal")).isEqualTo("defense");

        assertThat(ValidationBoardService.normalizeArgumentKind("judge")).isEqualTo("verdict");
        assertThat(ValidationBoardService.normalizeArgumentKind("ruling")).isEqualTo("verdict");

        assertThat(ValidationBoardService.normalizeArgumentKind("  ATTACK ")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind(" Prosecutor\t")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("FATAL_MORTALITY")).isEqualTo("attack");
        assertThat(ValidationBoardService.normalizeArgumentKind("  Rebuttal  ")).isEqualTo("defense");
        assertThat(ValidationBoardService.normalizeArgumentKind(" Judge ")).isEqualTo("verdict");

        assertThat(ValidationBoardService.normalizeArgumentKind(null)).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("   \t\n")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("fatal")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("fatal-risk")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("advocate")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("unrecognized")).isEqualTo("unknown");
        assertThat(ValidationBoardService.normalizeArgumentKind("x".repeat(100))).isEqualTo("unknown");
    }

    @Test
    void persistNormalizesArgumentKindBeforeSavingWhilePreservingRunArtifact() throws Exception {
        ProjectRepository projects = mock(ProjectRepository.class);
        ValidationRunRepository runs = mock(ValidationRunRepository.class);
        AgentTaskRepository tasks = mock(AgentTaskRepository.class);
        TaskDependencyRepository dependencies = mock(TaskDependencyRepository.class);
        RunArtifactRepository artifacts = mock(RunArtifactRepository.class);
        ValidationBoardArgumentRepository argumentRepo = mock(ValidationBoardArgumentRepository.class);

        ValidationRun run = run("run", "project", "user");
        AgentTask task = task("task", "run", "prosecutor");
        task.setStatus("running");
        task.setAttemptCount(1);
        when(runs.findByIdAndUserIdAndProjectId("run", "user", "project")).thenReturn(Optional.of(run));
        when(runs.findById("run")).thenReturn(Optional.of(run));
        when(tasks.findByIdForUpdate("task")).thenReturn(Optional.of(task));
        when(tasks.findByRunIdOrderById("run")).thenReturn(List.of(task));

        ValidationBoardService service = new ValidationBoardService(projects, runs, tasks, dependencies, artifacts,
                argumentRepo, mock(RunEventRepository.class),
                mock(ClaimRepository.class), mock(EvidenceRepository.class), mock(SourceRepository.class),
                mock(HypothesisRepository.class), mock(ExperimentRepository.class), new ObjectMapper());

        ValidationBoardService.Result result = new ValidationBoardService.Result(
                "Summary",
                List.of(),
                List.of(),
                List.of(
                        new ValidationBoardService.ArgumentInput("attack", "Canonical attack", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("prosecutor", "Prosecutor alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("con", "Con alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("  FATAL_FLAW  ", "Fatal flaw prefix", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("defender", "Defender alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("pro", "Pro alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput(" Rebuttal ", "Rebuttal alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("judge", "Judge alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("RULING", "Ruling alias", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("advocate", "Advocate fallback", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("fatal-risk", "Hyphen fatal fallback", "open", List.of()),
                        new ValidationBoardService.ArgumentInput("   ", "Blank fallback", "open", List.of()),
                        new ValidationBoardService.ArgumentInput(null, "Null fallback", "open", List.of())
                ),
                List.of(),
                List.of()
        );

        service.complete("user", "project", "run", "task", result, new ValidationBoardService.Usage(10, 20, 30));

        var savedArgs = org.mockito.ArgumentCaptor.forClass(ValidationBoardArgument.class);
        verify(argumentRepo, times(13)).save(savedArgs.capture());
        assertThat(savedArgs.getAllValues())
                .extracting(ValidationBoardArgument::getKind)
                .containsExactly(
                        "attack",
                        "attack",
                        "attack",
                        "attack",
                        "defense",
                        "defense",
                        "defense",
                        "verdict",
                        "verdict",
                        "unknown",
                        "unknown",
                        "unknown",
                        "unknown"
                );

        var savedArtifact = org.mockito.ArgumentCaptor.forClass(RunArtifact.class);
        verify(artifacts).save(savedArtifact.capture());
        assertThat(savedArtifact.getValue().getContentJson()).contains("\"kind\":\"prosecutor\"");
    }

    private static ValidationBoardService service(ProjectRepository projects,ValidationRunRepository runs,AgentTaskRepository tasks,TaskDependencyRepository dependencies,RunArtifactRepository artifacts){return new ValidationBoardService(projects,runs,tasks,dependencies,artifacts,mock(ValidationBoardArgumentRepository.class),mock(RunEventRepository.class),mock(ClaimRepository.class),mock(EvidenceRepository.class),mock(SourceRepository.class),mock(HypothesisRepository.class),mock(ExperimentRepository.class),new ObjectMapper());}
    private static ValidationRun run(String id,String project,String user){ValidationRun value=new ValidationRun();value.setProjectId(project);value.setUserId(user);value.setStatus("queued");value.setPipelineVersion("validation-board-v1");value.setIdempotencyKey("key");set(value,"id",id);return value;}
    private static AgentTask task(String id,String run,String role){AgentTask value=new AgentTask();value.setRunId(run);value.setRole(role);value.setStatus("queued");set(value,"id",id);return value;}
    private static void set(Object target,String field,Object value){
        Class<?> current = target.getClass();
        while (current != null) {
            try {
                Field f=current.getDeclaredField(field);
                f.setAccessible(true);
                f.set(target,value);
                return;
            } catch (NoSuchFieldException e) {
                current = current.getSuperclass();
            } catch (ReflectiveOperationException e) {
                throw new AssertionError(e);
            }
        }
        throw new AssertionError("Field " + field + " not found on " + target.getClass());
    }
}
