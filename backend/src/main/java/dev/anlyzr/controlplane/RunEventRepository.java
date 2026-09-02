package dev.analyzr.controlplane;
import org.springframework.data.jpa.repository.JpaRepository; import java.util.List;
public interface RunEventRepository extends JpaRepository<RunEvent,String> { List<RunEvent> findByRunIdOrderByCreatedAtAsc(String runId); }
