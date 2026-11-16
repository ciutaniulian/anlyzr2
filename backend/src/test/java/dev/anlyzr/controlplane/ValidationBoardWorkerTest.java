package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ValidationBoardWorkerTest {

    private ValidationBoardService boardService;
    private BoardTaskProvider provider;
    private ProjectRepository projectRepository;
    private BoardUsageLedger ledger;
    private ValidationBoardWorker worker;

    @BeforeEach
    void setUp() {
        boardService = mock(ValidationBoardService.class);
        provider = mock(BoardTaskProvider.class);
        projectRepository = mock(ProjectRepository.class);
        ledger = mock(BoardUsageLedger.class);
        worker = new ValidationBoardWorker(boardService, provider, ledger);
    }

    @Test
    void processOneSuccessfullyCompletesTaskAndRecordsLedger() throws Exception {
        ValidationRun run = new ValidationRun();
        set(run, "id", "run-1");
        run.setProjectId("proj-1");
        run.setInputIdea("B2B SaaS tool"); run.setInputTargetCustomer("SMBs");
        run.setUserId("user-1");

        AgentTask task = new AgentTask();
        set(task, "id", "task-1");
        task.setRole("prosecutor");
        task.setStatus("running");

        ValidationBoardService.WorkerTask item = new ValidationBoardService.WorkerTask(run, task);
        when(boardService.claimNextForWorker()).thenReturn(Optional.of(item)).thenReturn(Optional.empty());

        Project project = new Project();
        set(project, "id", "proj-1");
        project.setOriginalIdea("B2B SaaS tool");
        project.setTargetCustomer("SMBs");


        ValidationBoardService.Result result = new ValidationBoardService.Result("Summary", java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of());
        ValidationBoardService.Usage usage = new ValidationBoardService.Usage(100, 200, 50);
        when(provider.execute(eq("prosecutor"), eq("B2B SaaS tool"), eq("SMBs"), any())).thenReturn(new BoardTaskProvider.ProviderResult(result, usage));

        boolean ok = worker.processOne();

        assertThat(ok).isTrue();
        verify(boardService).completeWorkerTask(item, result, usage);
        verify(ledger).record(item, usage);
    }

    @Test
    void processOneHandlesProviderExceptionAndFailsWorkerTask() throws Exception {
        ValidationRun run = new ValidationRun();
        set(run, "id", "run-1");
        run.setProjectId("proj-1");
        run.setInputIdea("B2B SaaS tool"); run.setInputTargetCustomer("SMBs");
        run.setUserId("user-1");

        AgentTask task = new AgentTask();
        set(task, "id", "task-1");
        task.setRole("prosecutor");

        ValidationBoardService.WorkerTask item = new ValidationBoardService.WorkerTask(run, task);
        when(boardService.claimNextForWorker()).thenReturn(Optional.of(item)).thenReturn(Optional.empty());

        Project project = new Project();


        when(provider.execute(any(), any(), any(), any())).thenThrow(new BoardProviderException("rate_limited", "Rate limit exceeded"));

        boolean ok = worker.processOne();

        assertThat(ok).isTrue();
        verify(boardService).failWorkerTask(item, "rate_limited", "Rate limit exceeded");
    }

    @Test
    void processAvailableLoopsUntilNoTasksRemain() throws Exception {
        ValidationRun run = new ValidationRun();
        set(run, "id", "run-1");
        run.setProjectId("proj-1");
        run.setInputIdea("B2B SaaS tool"); run.setInputTargetCustomer("SMBs");
        run.setUserId("user-1");

        AgentTask task1 = new AgentTask();
        set(task1, "id", "task-1");
        task1.setRole("problem_investigator");

        AgentTask task2 = new AgentTask();
        set(task2, "id", "task-2");
        task2.setRole("prosecutor");

        ValidationBoardService.WorkerTask item1 = new ValidationBoardService.WorkerTask(run, task1);
        ValidationBoardService.WorkerTask item2 = new ValidationBoardService.WorkerTask(run, task2);

        when(boardService.claimNextForWorker())
            .thenReturn(Optional.of(item1))
            .thenReturn(Optional.of(item2))
            .thenReturn(Optional.empty());

        Project project = new Project();


        ValidationBoardService.Result result = new ValidationBoardService.Result("Summary", java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of());
        ValidationBoardService.Usage usage = new ValidationBoardService.Usage(50, 50, 10);
        when(provider.execute(any(), any(), any(), any())).thenReturn(new BoardTaskProvider.ProviderResult(result, usage));

        int processed = worker.processAvailable();

        assertThat(processed).isEqualTo(2);
        verify(boardService, times(2)).completeWorkerTask(any(), any(), any());
    }

    private static void set(Object target, String field, Object value) {
        try {
            Field f = target.getClass().getDeclaredField(field);
            f.setAccessible(true);
            f.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new AssertionError(e);
        }
    }

    @Test void runWakeupDrainsOnlyItsRunAndStopsIfFailureCannotBePersisted() throws Exception {
        ValidationRun run = new ValidationRun();
        run.setProjectId("project");
        AgentTask task = new AgentTask();
        var item = new ValidationBoardService.WorkerTask(run, task);
        when(boardService.claimNextForWorker("run-requested")).thenReturn(Optional.of(item), Optional.empty());

        when(provider.execute(any(), any(), any(), any())).thenThrow(new BoardProviderException("provider_timeout", "Timed out"));
        doThrow(new IllegalStateException("DB unavailable")).when(boardService).failWorkerTask(item, "provider_timeout", "Timed out");

        assertThat(worker.processRun("run-requested")).isFalse();
        verify(boardService, times(1)).claimNextForWorker("run-requested");
        verify(boardService, never()).claimNextForWorker();
        verifyNoInteractions(ledger);
    }

    @Test void duplicateWakeupWithNoQueuedWorkDoesNotCallProviderOrLedger() {
        when(boardService.claimNextForWorker("completed-run")).thenReturn(Optional.empty());
        assertThat(worker.processRun("completed-run")).isTrue();
        verifyNoInteractions(provider, ledger);
    }

    @Test
    void processAvailableExecutesReadyWaveConcurrentlyUpToMaxConcurrency() throws Exception {
        worker.setMaxConcurrency(2);

        ValidationRun run = new ValidationRun();
        set(run, "id", "run-1");
        run.setProjectId("proj-1");
        run.setInputIdea("AI tool");
        run.setInputTargetCustomer("Devs");
        run.setUserId("user-1");

        AgentTask task1 = new AgentTask();
        set(task1, "id", "task-1");
        task1.setRole("investigator-1");

        AgentTask task2 = new AgentTask();
        set(task2, "id", "task-2");
        task2.setRole("investigator-2");

        ValidationBoardService.WorkerTask item1 = new ValidationBoardService.WorkerTask(run, task1);
        ValidationBoardService.WorkerTask item2 = new ValidationBoardService.WorkerTask(run, task2);

        when(boardService.claimNextForWorker())
            .thenReturn(Optional.of(item1))
            .thenReturn(Optional.of(item2))
            .thenReturn(Optional.empty());

        java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(2);

        ValidationBoardService.Result result = new ValidationBoardService.Result("Summary", java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of(), java.util.List.of());
        ValidationBoardService.Usage usage = new ValidationBoardService.Usage(10, 10, 5);

        when(provider.execute(any(), any(), any(), any())).thenAnswer(invocation -> {
            latch.countDown();
            boolean finishedInTime = latch.await(2, java.util.concurrent.TimeUnit.SECONDS);
            assertThat(finishedInTime).isTrue();
            return new BoardTaskProvider.ProviderResult(result, usage);
        });

        int processed = worker.processAvailable();

        assertThat(processed).isEqualTo(2);
        verify(boardService, times(2)).completeWorkerTask(any(), any(), any());
    }
}
