package dev.anlyzr.controlplane;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface UsageLedgerRepository extends JpaRepository<UsageLedgerEntry,String> { List<UsageLedgerEntry> findByRunId(String runId); }
