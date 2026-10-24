package dev.anlyzr.controlplane;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ValidationBoardArgumentRepository extends JpaRepository<ValidationBoardArgument, String> {
    List<ValidationBoardArgument> findByRunIdOrderByCreatedAtAsc(String runId);
}
