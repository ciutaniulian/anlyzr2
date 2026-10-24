package dev.anlyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface EvidenceRepository extends JpaRepository<Evidence, String> {
    List<Evidence> findByProjectIdOrderByCapturedAtDesc(String projectId);
    List<Evidence> findByProjectId(String projectId);
    Optional<Evidence> findByIdAndProjectId(String id, String projectId);
}
