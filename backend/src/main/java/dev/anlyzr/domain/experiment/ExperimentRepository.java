package dev.anlyzr.domain.experiment;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ExperimentRepository extends JpaRepository<Experiment, String> {
    List<Experiment> findByProjectIdOrderByCreatedAtDesc(String projectId);
    List<Experiment> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
    Optional<Experiment> findByIdAndProjectId(String id, String projectId);

    @Query("SELECT ex.method, ex.hypothesis FROM Experiment ex WHERE ex.projectId = :projectId")
    List<Object[]> findMethodAndHypothesisByProjectId(@Param("projectId") String projectId);
}
