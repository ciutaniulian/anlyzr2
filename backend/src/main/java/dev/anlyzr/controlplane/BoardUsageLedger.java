package dev.anlyzr.controlplane;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Pricing is configuration, not a model assertion: operators set current rates per million tokens. */
@Service
public class BoardUsageLedger {
    private final UsageLedgerRepository entries; private final long inputMicrosPerMillion; private final long outputMicrosPerMillion;
    public BoardUsageLedger(UsageLedgerRepository entries,@Value("${anlyzr.board.cost.input-micros-per-million:0}") long inputMicrosPerMillion,@Value("${anlyzr.board.cost.output-micros-per-million:0}") long outputMicrosPerMillion){this.entries=entries;this.inputMicrosPerMillion=inputMicrosPerMillion;this.outputMicrosPerMillion=outputMicrosPerMillion;}
    @Transactional public void record(ValidationBoardService.WorkerTask task,ValidationBoardService.Usage usage){UsageLedgerEntry entry=new UsageLedgerEntry();entry.setUserId(task.run().getUserId());entry.setRunId(task.run().getId());entry.setEntryType("validation_board:"+task.task().getRole()+":"+safe(task.task().getProvider())+":"+safe(task.task().getModel()));entry.setCreditsDelta(0);entry.setTokenUsage(usage.inputTokens()+usage.outputTokens());entry.setToolCalls(1);entry.setCostMicros((usage.inputTokens()*inputMicrosPerMillion+usage.outputTokens()*outputMicrosPerMillion)/1_000_000);entries.save(entry);} private String safe(String value){return value==null||value.isBlank()?"unspecified":value;}
}
