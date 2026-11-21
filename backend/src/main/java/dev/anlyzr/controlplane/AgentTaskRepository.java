package dev.anlyzr.controlplane;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface AgentTaskRepository extends JpaRepository<AgentTask, String> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT t FROM AgentTask t WHERE t.id = :id")
    java.util.Optional<AgentTask> findByIdForUpdate(@Param("id") String id);
    List<AgentTask> findByRunIdOrderById(String runId);
    List<AgentTask> findByRunIdInOrderById(Collection<String> runIds);
    List<AgentTask> findByStatusOrderById(String status);
    List<AgentTask> findByStatusAndLeaseUntilBefore(String status, Instant before);

    @Query("SELECT t FROM AgentTask t WHERE t.status = 'queued' " +
           "AND NOT EXISTS (" +
           "    SELECT 1 FROM TaskDependency d " +
           "    WHERE d.taskId = t.id " +
           "      AND NOT EXISTS (" +
           "          SELECT 1 FROM AgentTask dep " +
           "          WHERE dep.id = d.dependsOnTaskId AND dep.status = 'completed'" +
           "      )" +
           ") ORDER BY t.id ASC")
    List<AgentTask> findReadyQueuedTasks(org.springframework.data.domain.Pageable pageable);

    default List<AgentTask> findReadyQueuedTasks() {
        return findReadyQueuedTasks(org.springframework.data.domain.PageRequest.of(0, 50));
    }

    @Query("SELECT t FROM AgentTask t WHERE t.status = 'queued' " +
           "AND t.runId = :runId " +
           "AND NOT EXISTS (" +
           "    SELECT 1 FROM TaskDependency d " +
           "    WHERE d.taskId = t.id " +
           "      AND NOT EXISTS (" +
           "          SELECT 1 FROM AgentTask dep " +
           "          WHERE dep.id = d.dependsOnTaskId AND dep.status = 'completed'" +
           "      )" +
           ") ORDER BY t.id ASC")
    List<AgentTask> findReadyQueuedTasksByRunId(@Param("runId") String runId);

    @Modifying
    @Transactional
    @Query("UPDATE AgentTask t SET t.status = 'running', t.claimedAt = :now, t.leaseUntil = :leaseUntil, t.attemptCount = t.attemptCount + 1 " +
           "WHERE t.id = :id AND t.status = 'queued'")
    int claimIfQueued(@Param("id") String id, @Param("now") Instant now, @Param("leaseUntil") Instant leaseUntil);
}
