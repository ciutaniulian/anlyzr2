package dev.anlyzr.controlplane;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

/** DB-backed worker; its durable claim lease makes duplicate queue deliveries harmless. */
@Component
@ConditionalOnProperty(name = "anlyzr.board.worker.enabled", havingValue = "true")
public class ValidationBoardWorker {
    private final ValidationBoardService board;
    private final BoardTaskProvider provider;
    private final BoardTaskCompletionService completion;
    private final AtomicBoolean sweepInFlight = new AtomicBoolean(false);

    @Autowired(required = false)
    @Qualifier("boardWorkerExecutor")
    private Executor boardWorkerExecutor;

    @Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;

    @org.springframework.beans.factory.annotation.Value("${anlyzr.board.worker.concurrency:${ANLYZR_AI_MAX_CONCURRENT_CALLS:2}}")
    private int maxConcurrency = 2;

    void setMaxConcurrency(int maxConcurrency) {
        this.maxConcurrency = Math.max(1, maxConcurrency);
    }

    void setBoardWorkerExecutor(Executor boardWorkerExecutor) {
        this.boardWorkerExecutor = boardWorkerExecutor;
    }

    public ValidationBoardWorker(ValidationBoardService board, BoardTaskProvider provider, BoardUsageLedger ledger) {
        this(board, provider, new BoardTaskCompletionService(board, ledger));
    }

    @Autowired
    public ValidationBoardWorker(ValidationBoardService board, BoardTaskProvider provider, BoardTaskCompletionService completion) {
        this.board = board;
        this.provider = provider;
        this.completion = completion;
    }

    @Scheduled(fixedDelayString = "${anlyzr.board.worker.poll-ms:5000}")
    public void poll() {
        board.recoverExpiredLeases();
        if (boardWorkerExecutor == null) {
            processAvailable();
            return;
        }
        if (!sweepInFlight.compareAndSet(false, true)) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                processAvailable();
            } finally {
                sweepInFlight.set(false);
            }
        }, boardWorkerExecutor);
    }

    /**
     * Drains all ready tasks across active runs in dependency order.
     * As tasks complete, newly unblocked child tasks become eligible and are claimed.
     * Returns the number of successfully processed tasks in this sweep.
     */
    public int processAvailable() {
        int processed = 0;
        int waveLimit = Math.max(1, maxConcurrency);
        while (true) {
            java.util.List<ValidationBoardService.WorkerTask> wave = new java.util.ArrayList<>();
            for (int i = 0; i < waveLimit; i++) {
                var next = board.claimNextForWorker();
                if (next.isEmpty()) {
                    break;
                }
                wave.add(next.get());
                if (!isParallelEligible(next.get().task())) {
                    break;
                }
            }
            if (wave.isEmpty()) {
                break;
            }
            if (wave.size() == 1) {
                if (!executeClaimed(wave.get(0))) break;
                processed++;
            } else {
                int successCount = executeWave(wave);
                processed += Math.abs(successCount);
                if (successCount < 0) break;
            }
        }
        return processed;
    }

    /** Returns false only when failure could not be made durable; callers must then leave a queue message unacknowledged. */
    public boolean processOne() {
        var next = board.claimNextForWorker();
        if (next.isEmpty()) return true;
        return executeClaimed(next.get());
    }

    /** SQS is a wakeup for durable DB work; the scheduled sweep also recovers interrupted attempts. */
    public boolean processRun(String runId) {
        int waveLimit = Math.max(1, maxConcurrency);
        while (true) {
            java.util.List<ValidationBoardService.WorkerTask> wave = new java.util.ArrayList<>();
            for (int i = 0; i < waveLimit; i++) {
                var next = board.claimNextForWorker(runId);
                if (next.isEmpty()) {
                    break;
                }
                wave.add(next.get());
                if (!isParallelEligible(next.get().task())) {
                    break;
                }
            }
            if (wave.isEmpty()) {
                return true;
            }
            if (wave.size() == 1) {
                if (!executeClaimed(wave.get(0))) {
                    return false;
                }
            } else if (executeWave(wave) < 0) {
                return false;
            }
        }
    }

    private static boolean isParallelEligible(AgentTask task) {
        if (task == null) return false;
        String role = task.getRole();
        return role != null && role.contains("investigator");
    }

    private record PreparedTask(ValidationBoardService.WorkerTask item, BoardTaskProvider.TaskContext context, Exception contextError) {}
    private record ExecutionOutcome(ValidationBoardService.WorkerTask item, BoardTaskProvider.ProviderResult output, Exception error) {}

    /**
     * Reads DB context on the caller thread, executes slow AI provider calls concurrently on virtual threads,
     * and commits completions/failures sequentially on the caller thread to avoid DB lock contention.
     * Returns negative count if any failure could not be persisted.
     */
    private int executeWave(java.util.List<ValidationBoardService.WorkerTask> wave) {
        java.util.List<PreparedTask> prepared = new java.util.ArrayList<>(wave.size());
        for (var item : wave) {
            try {
                prepared.add(new PreparedTask(item, board.contextFor(item), null));
            } catch (Exception e) {
                prepared.add(new PreparedTask(item, null, e));
            }
        }
        java.util.List<ExecutionOutcome> outcomes = new java.util.ArrayList<>(wave.size());
        try (var executor = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            java.util.List<java.util.concurrent.CompletableFuture<ExecutionOutcome>> futures = new java.util.ArrayList<>(wave.size());
            for (var p : prepared) {
                if (p.contextError() != null) {
                    futures.add(java.util.concurrent.CompletableFuture.completedFuture(new ExecutionOutcome(p.item(), null, p.contextError())));
                } else {
                    futures.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> {
                        try {
                            var out = provider.execute(p.item().task().getRole(), p.item().run().getInputIdea(),
                                    p.item().run().getInputTargetCustomer(), p.context());
                            return new ExecutionOutcome(p.item(), out, null);
                        } catch (Exception e) {
                            return new ExecutionOutcome(p.item(), null, e);
                        }
                    }, executor));
                }
            }
            for (var future : futures) {
                outcomes.add(future.join());
            }
        }
        int completedCount = 0;
        boolean allPersisted = true;
        for (var outcome : outcomes) {
            if (outcome.error() == null) {
                try {
                    completion.complete(outcome.item(), outcome.output().result(), outcome.output().usage());
                    completedCount++;
                } catch (Exception e) {
                    if (persistFailure(outcome.item(), "worker_error", e.getMessage() == null ? "Unexpected worker error" : e.getMessage())) {
                        completedCount++;
                    } else {
                        allPersisted = false;
                    }
                }
            } else if (outcome.error() instanceof BoardProviderException bpe) {
                if (metrics != null) metrics.recordAiProviderFailure();
                if (persistFailure(outcome.item(), bpe.code(), bpe.getMessage())) {
                    completedCount++;
                } else {
                    allPersisted = false;
                }
            } else {
                String msg = outcome.error().getMessage() == null ? "Unexpected worker error" : outcome.error().getMessage();
                if (persistFailure(outcome.item(), "worker_error", msg)) {
                    completedCount++;
                } else {
                    allPersisted = false;
                }
            }
        }
        return allPersisted ? completedCount : -completedCount;
    }

    private boolean executeClaimed(ValidationBoardService.WorkerTask item) {
        try {
            var output = provider.execute(item.task().getRole(), item.run().getInputIdea(),
                    item.run().getInputTargetCustomer(), board.contextFor(item));
            completion.complete(item, output.result(), output.usage());
            return true;
        } catch (BoardProviderException e) {
            if (metrics != null) metrics.recordAiProviderFailure();
            return persistFailure(item, e.code(), e.getMessage());
        } catch (Exception e) {
            return persistFailure(item, "worker_error", e.getMessage() == null ? "Unexpected worker error" : e.getMessage());
        }
    }

    private boolean persistFailure(ValidationBoardService.WorkerTask item, String code, String message) {
        try {
            board.failWorkerTask(item, code, message);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }
}
