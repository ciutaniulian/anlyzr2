package dev.analyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SourceRepository extends JpaRepository<Source, String> {
    List<Source> findByProjectIdOrderByCapturedAtDesc(String projectId);
}
