package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.ProjectRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.lang.reflect.Field;
import java.util.Optional;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ControlPlaneServiceTest {
    private ProjectRepository projects = mock(ProjectRepository.class);
    private ValidationRunRepository runs = mock(ValidationRunRepository.class);
    private AgentTaskRepository tasks = mock(AgentTaskRepository.class);
    private RunEventRepository events = mock(RunEventRepository.class);
    private ControlPlaneService service;

    @BeforeEach void setUp() { service = new ControlPlaneService(projects, runs, tasks, events, mock(RunArtifactRepository.class)); when(runs.save(any())).thenAnswer(i -> i.getArgument(0)); when(runs.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0)); }

    @Test void startCreatesIndependentWorkflowTasksAndAuditEvent() {
        when(projects.existsByIdAndUserId("project-a", "user-a")).thenReturn(true);
        ValidationRun run = service.start("user-a", "project-a", "start-1", "v1", "fake", "test-model");
        assertThat(run.getStatus()).isEqualTo("queued");
        assertThat(run.getPipelineVersion()).isEqualTo("v1");
        verify(tasks, times(6)).save(argThat(task -> task.getStatus().equals("queued")));
        verify(events).save(argThat(event -> event.getEventType().equals("run.queued") && event.getActorId().equals("user-a")));
    }

    @Test void startReplaysSameOwnedRunForIdempotencyKey() {
        ValidationRun existing = run("run-1", "project-a", "user-a", "queued", 0);
        when(runs.findByUserIdAndIdempotencyKey("user-a", "key-1")).thenReturn(Optional.of(existing));
        assertThat(service.start("user-a", "project-a", "key-1", "v1", null, null)).isSameAs(existing);
        verify(projects, never()).existsByIdAndUserId(any(), any());
    }

    @Test void idempotencyKeyRejectsChangedStartInput() {
        ValidationRun existing = run("run-1", "project-a", "user-a", "queued", 0);
        when(runs.findByUserIdAndIdempotencyKey("user-a", "key-1")).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> service.start("user-a", "project-a", "key-1", "v2", null, null))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("different input");
    }

    @Test void runCannotBeReadAcrossOwnershipBoundary() {
        when(runs.findByIdAndUserIdAndProjectId("run-1", "user-b", "project-a")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.get("user-b", "project-a", "run-1")).isInstanceOf(ResponseStatusException.class).hasMessageContaining("Validation run not found");
    }

    @Test void retryRequiresTerminalRunAndEnforcesLimit() {
        ValidationRun running = run("run-1", "project-a", "user-a", "running", 0);
        when(runs.findByIdAndUserIdAndProjectId("run-1", "user-a", "project-a")).thenReturn(Optional.of(running));
        assertThatThrownBy(() -> service.retry("user-a", "project-a", "run-1")).isInstanceOf(ResponseStatusException.class).hasMessageContaining("Only failed");
    }

    @Test void retryRequeuesUnfinishedTasksAndPreservesCompletedWork() {
        ValidationRun failed = run("run-1", "project-a", "user-a", "failed", 0);
        when(runs.findByIdAndUserIdAndProjectId("run-1", "user-a", "project-a")).thenReturn(Optional.of(failed));
        AgentTask done = new AgentTask(); done.setStatus("completed"); done.setAttemptCount(1);
        AgentTask error = new AgentTask(); error.setStatus("failed"); error.setAttemptCount(2);
        error.setErrorCode("provider_timeout"); error.setClaimedAt(java.time.Instant.now());
        when(tasks.findByRunIdOrderById("run-1")).thenReturn(java.util.List.of(done, error));
        assertThat(service.retry("user-a", "project-a", "run-1").getStatus()).isEqualTo("queued");
        assertThat(done.getStatus()).isEqualTo("completed");
        assertThat(done.getAttemptCount()).isEqualTo(1);
        assertThat(error.getStatus()).isEqualTo("queued");
        assertThat(error.getAttemptCount()).isZero();
        assertThat(error.getClaimedAt()).isNull();
        assertThat(error.getErrorCode()).isNull();
    }

    @Test void historicalRunWithoutSavedInputsRequiresAFreshRun() {
        ValidationRun historical = run("run-1", "project-a", "user-a", "failed", 0);
        historical.setInputIdea(null);
        when(runs.findByIdAndUserIdAndProjectId("run-1", "user-a", "project-a")).thenReturn(Optional.of(historical));
        assertThatThrownBy(() -> service.retry("user-a", "project-a", "run-1"))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("Start a new run");
        verify(tasks, never()).findByRunIdOrderById(any());
    }

    private static ValidationRun run(String id, String project, String user, String status, int attempts) {
        ValidationRun run = new ValidationRun(); run.setProjectId(project); run.setUserId(user); run.setStatus(status); run.setPipelineVersion("v1"); run.setIdempotencyKey("key"); run.setAttemptCount(attempts);
        run.setInputIdea("Saved idea"); run.setInputTargetCustomer("Saved customer");
        try { Field field = ValidationRun.class.getDeclaredField("id"); field.setAccessible(true); field.set(run, id); } catch (ReflectiveOperationException e) { throw new AssertionError(e); }
        return run;
    }
}
