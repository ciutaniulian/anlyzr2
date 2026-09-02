package dev.analyzr.domain.experiment;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ExperimentRepository extends JpaRepository<Experiment, String> {
    List<Experiment> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<Experiment> findByIdAndProjectId(String id, String projectId);
}
