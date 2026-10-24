package dev.anlyzr.controlplane;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** A completed result and its actual provider usage must commit together. */
@Service
public class BoardTaskCompletionService {
    private final ValidationBoardService board;
    private final BoardUsageLedger ledger;
    public BoardTaskCompletionService(ValidationBoardService board, BoardUsageLedger ledger) {
        this.board = board;
        this.ledger = ledger;
    }
    @Transactional
    public void complete(ValidationBoardService.WorkerTask item, ValidationBoardService.Result result, ValidationBoardService.Usage usage) {
        board.completeWorkerTask(item, result, usage);
        ledger.record(item, usage);
    }
}
