package dev.anlyzr.controlplane;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DB-backed worker; its durable claim lease makes duplicate queue deliveries harmless. */
@Component
@ConditionalOnProperty(name = "anlyzr.board.worker.enabled", havingValue = "true")
public class ValidationBoardWorker {
    private final ValidationBoardService board;
    private final BoardTaskProvider provider;
    private final BoardTaskCompletionService completion;

    public ValidationBoardWorker(ValidationBoardService board, BoardTaskProvider provider, BoardUsageLedger ledger) {
        this(board, provider, new BoardTaskCompletionService(board, ledger));
    }

    @org.springframework.beans.factory.annotation.Autowired
    public ValidationBoardWorker(ValidationBoardService board, BoardTaskProvider provider, BoardTaskCompletionService completion) {
        this.board = board;
        this.provider = provider;
        this.completion = completion;
    }

    @Scheduled(fixedDelayString = "${anlyzr.board.worker.poll-ms:5000}")
    public void poll() {
        board.recoverExpiredLeases();
        processAvailable();
    }

    /**
     * Drains all ready tasks across active runs in dependency order.
     * As tasks complete, newly unblocked child tasks become eligible and are claimed.
     * Returns the number of successfully processed tasks in this sweep.
     */
    public int processAvailable() {
        int processed = 0;
        while (true) {
            var next = board.claimNextForWorker();
            if (next.isEmpty()) {
                break;
            }
            if (!executeClaimed(next.get())) break;
            processed++;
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
        while (true) {
            var next = board.claimNextForWorker(runId);
            if (next.isEmpty()) return true;
            if (!executeClaimed(next.get())) return false;
        }
    }

    private boolean executeClaimed(ValidationBoardService.WorkerTask item) {
        try {
            var output = provider.execute(item.task().getRole(), item.run().getInputIdea(),
                    item.run().getInputTargetCustomer(), board.contextFor(item));
            completion.complete(item, output.result(), output.usage());
            return true;
        } catch (BoardProviderException e) {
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
