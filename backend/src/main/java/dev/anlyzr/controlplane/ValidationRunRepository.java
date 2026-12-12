package dev.anlyzr.controlplane;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.Optional;
import java.util.List;

public interface ValidationRunRepository extends JpaRepository<ValidationRun, String> {
    Optional<ValidationRun> findByIdAndUserIdAndProjectId(String id, String userId, String projectId);
    Optional<ValidationRun> findByUserIdAndIdempotencyKey(String userId, String idempotencyKey);
    Optional<ValidationRun> findFirstByProjectIdAndUserIdAndPipelineVersionOrderByCreatedAtDesc(String projectId, String userId, String pipelineVersion);
    Optional<ValidationRun> findFirstByProjectIdAndPipelineVersionOrderByCreatedAtDesc(String projectId, String pipelineVersion);
    Optional<ValidationRun> findFirstByProjectIdAndUserIdOrderByCreatedAtDesc(String projectId, String userId);
    Optional<ValidationRun> findFirstByProjectIdOrderByCreatedAtDesc(String projectId);
    List<ValidationRun> findByProjectIdAndUserIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(String projectId, String userId);
    List<ValidationRun> findByProjectIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(String projectId);
    List<ValidationRun> findByProjectIdInAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(Collection<String> projectIds);
    long countByUserId(String userId);
    long countByStatusIn(List<String> statuses);
}
