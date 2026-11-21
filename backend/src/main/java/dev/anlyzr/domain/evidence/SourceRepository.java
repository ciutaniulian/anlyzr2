package dev.anlyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SourceRepository extends JpaRepository<Source, String> {
    List<Source> findByProjectIdOrderByCapturedAtDesc(String projectId);
    List<Source> findByProjectIdInOrderByCapturedAtDesc(Collection<String> projectIds);
    Optional<Source> findByProjectIdAndUrl(String projectId, String url);
}
