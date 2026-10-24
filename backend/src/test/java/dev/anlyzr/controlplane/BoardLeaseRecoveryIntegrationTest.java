package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;

@SpringBootTest(properties = "anlyzr.board.worker.enabled=false")
@ActiveProfiles("dev")
class BoardLeaseRecoveryIntegrationTest {
    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry registry) {
        String configured = System.getProperty("spring.datasource.url", System.getenv("SPRING_DATASOURCE_URL"));
        if (configured == null || configured.isBlank()) {
            // Other cached contexts can have active workers; they must not claim these race fixtures.
            registry.add("spring.datasource.url", () -> "jdbc:h2:mem:board-lease-recovery;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL");
        }
    }

    @Autowired ValidationBoardService board;
    @Autowired ControlPlaneService control;
    @Autowired BoardTaskCompletionService completion;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ValidationRunRepository runs;
    @Autowired EntityManager em;
    @Autowired JdbcTemplate jdbc;
    @SpyBean AgentTaskRepository tasks;
    @SpyBean UsageLedgerRepository ledgerEntries;

    @Test
    void accountingFailureRollsBackCompletedTaskAndArtifact() {
        var item = expiredTask();
        doThrow(new org.springframework.dao.TransientDataAccessResourceException("Accounting unavailable"))
                .when(ledgerEntries).save(any(UsageLedgerEntry.class));
        assertThatThrownBy(() -> completion.complete(item,
                new ValidationBoardService.Result("Must roll back", null, null, null, null, null),
                new ValidationBoardService.Usage(10, 20, 1)))
                .isInstanceOf(org.springframework.dao.TransientDataAccessResourceException.class);
        assertThat(tasks.findById(item.task().getId()).orElseThrow().getStatus()).isEqualTo("running");
        assertThat(runs.findById(item.run().getId()).orElseThrow().getStatus()).isEqualTo("running");
        assertNoCompletedOutput(item);
    }

    @Test
    void staleWorkerCannotCompleteOrFailTheNewAttempt() {
        var item = expiredTask();
        jdbc.update("UPDATE agent_tasks SET attempt_count = attempt_count + 1 WHERE id = ?", item.task().getId());
        assertThatThrownBy(() -> completion.complete(item,
                new ValidationBoardService.Result("Obsolete result", null, null, null, null, null),
                new ValidationBoardService.Usage(10, 20, 1)))
                .isInstanceOfSatisfying(org.springframework.web.server.ResponseStatusException.class,
                        failure -> assertThat(failure.getStatusCode().value()).isEqualTo(409));
        board.failWorkerTask(item, "obsolete_failure", "Must not overwrite current attempt");
        AgentTask current = tasks.findById(item.task().getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo("running");
        assertThat(current.getAttemptCount()).isEqualTo(2);
        assertThat(current.getErrorCode()).isNull();
        assertThat(runs.findById(item.run().getId()).orElseThrow().getStatus()).isEqualTo("running");
        assertNoCompletedOutput(item);
    }

    private void assertNoCompletedOutput(ValidationBoardService.WorkerTask item) {
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM run_artifacts WHERE task_id = ?", Integer.class,
                item.task().getId())).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                item.run().getId())).isZero();
    }

    @Test
    void realWorkerClaimCanCompleteAfterDatabaseTimestampRoundTrip() {
        var seed = expiredTask();
        jdbc.update("UPDATE agent_tasks SET status = 'queued', attempt_count = 0, claimed_at = NULL, lease_until = NULL WHERE id = ?",
                seed.task().getId());
        doAnswer(call -> em.createQuery("SELECT t FROM AgentTask t WHERE t.status = 'queued' AND t.id = :id", AgentTask.class)
                .setParameter("id", seed.task().getId()).getResultList()).when(tasks).findByStatusOrderById("queued");
        var claimed = board.claimNextForWorker().orElseThrow();
        completion.complete(claimed,
                new ValidationBoardService.Result("Real claimed result", null, null, null, null, null),
                new ValidationBoardService.Usage(10, 20, 1));
        assertThat(tasks.findById(claimed.task().getId()).orElseThrow().getStatus()).isEqualTo("completed");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                claimed.run().getId())).isEqualTo(1);
    }

    @Test
    void concurrentRunWakeupsClaimOnceAndRepeatedCompletionRecordsOneCharge() throws Exception {
        var seed = expiredTask();
        jdbc.update("UPDATE agent_tasks SET status = 'queued', attempt_count = 0, claimed_at = NULL, lease_until = NULL WHERE id = ?",
                seed.task().getId());
        var executor = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        try {
            java.util.concurrent.Callable<java.util.Optional<ValidationBoardService.WorkerTask>> claim = () -> {
                assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
                return board.claimNextForWorker(seed.run().getId());
            };
            var first = executor.submit(claim);
            var second = executor.submit(claim);
            start.countDown();
            var claimed = java.util.stream.Stream.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS))
                    .flatMap(java.util.Optional::stream).toList();
            assertThat(claimed).hasSize(1);
            var result = new ValidationBoardService.Result("Committed once", null, null, null, null, null);
            var usage = new ValidationBoardService.Usage(10, 20, 1);
            completion.complete(claimed.getFirst(), result, usage);
            assertThatThrownBy(() -> completion.complete(claimed.getFirst(), result, usage))
                    .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
            assertThat(board.claimNextForWorker(seed.run().getId())).isEmpty();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM run_artifacts WHERE task_id = ?", Integer.class,
                    seed.task().getId())).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                    seed.run().getId())).isEqualTo(1);
        } finally {
            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void expiredAttemptCanBeRecoveredAndOldResultCannotChargeAgain() {
        var interrupted = expiredTask();
        board.recoverExpiredLeases();
        var recovered = board.claimNextForWorker(interrupted.run().getId()).orElseThrow();
        assertThat(recovered.attemptCount()).isEqualTo(2);
        var result = new ValidationBoardService.Result("Recovered result", null, null, null, null, null);
        var usage = new ValidationBoardService.Usage(10, 20, 1);
        completion.complete(recovered, result, usage);
        assertThatThrownBy(() -> completion.complete(interrupted, result, usage))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                recovered.run().getId())).isEqualTo(1);
    }

    @Test void cancellationFencesRunningAttemptAndExplicitRetryCanActuallyComplete() {
        var interrupted = expiredTask();
        control.cancel(interrupted.run().getUserId(), interrupted.run().getProjectId(), interrupted.run().getId());
        assertThat(tasks.findById(interrupted.task().getId()).orElseThrow().getStatus()).isEqualTo("cancelled");
        var result = new ValidationBoardService.Result("Result after explicit retry", null, null, null, null, null);
        var usage = new ValidationBoardService.Usage(10, 20, 1);
        assertThatThrownBy(() -> completion.complete(interrupted, result, usage))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        assertNoCompletedOutput(interrupted);
        assertThat(board.claimNextForWorker(interrupted.run().getId())).isEmpty();
        control.retry(interrupted.run().getUserId(), interrupted.run().getProjectId(), interrupted.run().getId());
        assertThat(tasks.findById(interrupted.task().getId()).orElseThrow().getStatus()).isEqualTo("queued");
        var retried = board.claimNextForWorker(interrupted.run().getId()).orElseThrow();
        assertThatThrownBy(() -> completion.complete(interrupted, result, usage))
                .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        completion.complete(retried, result, usage);
        assertThat(runs.findById(interrupted.run().getId()).orElseThrow().getStatus()).isEqualTo("completed");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                interrupted.run().getId())).isEqualTo(1);
    }

    @Test
    void completionCommittedAfterExpiryScanMustNotBeRecovered() throws Exception {
        var item = expiredTask();
        raceExpiryScan(item, () -> completion.complete(item,
                new ValidationBoardService.Result("Completed once", null, null, null, null, null),
                new ValidationBoardService.Usage(10, 20, 1)));
        assertThat(tasks.findById(item.task().getId()).orElseThrow().getStatus()).isEqualTo("completed");
        assertThat(runs.findById(item.run().getId()).orElseThrow().getStatus()).isEqualTo("completed");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM run_artifacts WHERE task_id = ?", Integer.class,
                item.task().getId())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM usage_ledger WHERE run_id = ?", Integer.class,
                item.run().getId())).isEqualTo(1);
    }

    @Test
    void leaseRenewedAfterExpiryScanMustNotBeRecovered() throws Exception {
        var item = expiredTask();
        Instant renewedUntil = Instant.now().plusSeconds(600);
        raceExpiryScan(item, () -> jdbc.update("UPDATE agent_tasks SET lease_until = ? WHERE id = ?",
                java.sql.Timestamp.from(renewedUntil), item.task().getId()));
        AgentTask current = tasks.findById(item.task().getId()).orElseThrow();
        assertThat(current.getStatus()).isEqualTo("running");
        assertThat(current.getLeaseUntil()).isAfter(Instant.now());
        assertThat(current.getErrorCode()).isNull();
    }

    private void raceExpiryScan(ValidationBoardService.WorkerTask item, Runnable commitChange) throws Exception {
        CountDownLatch selected = new CountDownLatch(1);
        CountDownLatch changed = new CountDownLatch(1);
        doAnswer(call -> {
            List<AgentTask> result = em.createQuery(
                    "SELECT t FROM AgentTask t WHERE t.status = :status AND t.leaseUntil < :before AND t.id = :id", AgentTask.class)
                    .setParameter("status", call.getArgument(0))
                    .setParameter("before", call.getArgument(1))
                    .setParameter("id", item.task().getId()).getResultList();
            selected.countDown();
            assertThat(changed.await(15, TimeUnit.SECONDS)).as("Concurrent change committed before recovery continues").isTrue();
            return result;
        }).when(tasks).findByStatusAndLeaseUntilBefore(eq("running"), any(Instant.class));
        var executor = Executors.newSingleThreadExecutor();
        try {
            var recovery = executor.submit(() -> board.recoverExpiredLeases());
            assertThat(selected.await(15, TimeUnit.SECONDS)).as("Recovery selected the expired managed task").isTrue();
            commitChange.run();
            changed.countDown();
            assertThat(recovery.get(15, TimeUnit.SECONDS)).as("Stale expiry selection must not count as recovery").isZero();
        } finally {
            changed.countDown();
            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    private ValidationBoardService.WorkerTask expiredTask() {
        User user = new User();
        user.setEmail("lease." + System.nanoTime() + "@example.test");
        user.setName("Lease race");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = users.saveAndFlush(user);
        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Lease race");
        project.setOriginalIdea("Test a durable result");
        project.setTargetCustomer("Teams");
        project = projects.saveAndFlush(project);
        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setInputIdea(project.getOriginalIdea()); run.setInputTargetCustomer(project.getTargetCustomer());
        run.setStatus("running");
        run.setPipelineVersion("validation-board-v1");
        run.setIdempotencyKey("lease-test-" + System.nanoTime());
        run = runs.saveAndFlush(run);
        AgentTask task = new AgentTask();
        task.setRunId(run.getId());
        task.setRole("problem_investigator");
        task.setStatus("running");
        task.setAttemptCount(1);
        task.setClaimedAt(Instant.now().minusSeconds(700).truncatedTo(java.time.temporal.ChronoUnit.MILLIS));
        task.setLeaseUntil(Instant.now().minusSeconds(100));
        task = tasks.saveAndFlush(task);
        return new ValidationBoardService.WorkerTask(run, task);
    }
}
