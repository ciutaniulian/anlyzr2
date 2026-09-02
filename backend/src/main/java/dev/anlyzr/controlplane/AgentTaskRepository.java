package dev.analyzr.controlplane;
import org.springframework.data.jpa.repository.JpaRepository; import java.util.List;
public interface AgentTaskRepository extends JpaRepository<AgentTask,String> { List<AgentTask> findByRunIdOrderById(String runId); }
