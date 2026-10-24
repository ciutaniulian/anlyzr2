package dev.anlyzr.domain.hypothesis;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface HypothesisRepository extends JpaRepository<Hypothesis, String> {
    List<Hypothesis> findByProjectIdOrderByCreatedAtAsc(String projectId);
    Optional<Hypothesis> findByIdAndProjectId(String id, String projectId);

    @Query("SELECT h FROM Hypothesis h WHERE h.projectId = :projectId AND h.isCurrent = true")
    Optional<Hypothesis> findCurrentByProjectId(@Param("projectId") String projectId);

    @Modifying
    @Query("UPDATE Hypothesis h SET h.isCurrent = false WHERE h.projectId = :projectId")
    void clearCurrentForProject(@Param("projectId") String projectId);

    @Modifying
    @Query("UPDATE Hypothesis h SET h.isRiskiest = false WHERE h.projectId = :projectId")
    void clearRiskiestForProject(@Param("projectId") String projectId);
}
