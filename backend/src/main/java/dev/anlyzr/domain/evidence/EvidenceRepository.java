package dev.anlyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface EvidenceRepository extends JpaRepository<Evidence, String> {
    List<Evidence> findByProjectIdOrderByCapturedAtDesc(String projectId);
    List<Evidence> findByProjectIdInOrderByCapturedAtDesc(Collection<String> projectIds);
    List<Evidence> findByProjectId(String projectId);
    Optional<Evidence> findByIdAndProjectId(String id, String projectId);

    @Query("SELECT e.summary FROM Evidence e WHERE e.projectId = :projectId")
    List<String> findSummariesByProjectId(@Param("projectId") String projectId);
}
