package dev.analyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface EvidenceRepository extends JpaRepository<Evidence, String> {
    List<Evidence> findByProjectIdOrderByCapturedAtDesc(String projectId);
    List<Evidence> findByProjectId(String projectId);
}
