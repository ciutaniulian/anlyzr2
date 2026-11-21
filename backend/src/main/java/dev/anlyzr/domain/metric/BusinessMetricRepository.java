package dev.anlyzr.domain.metric;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BusinessMetricRepository extends JpaRepository<BusinessMetric, String> {
    List<BusinessMetric> findByProjectIdOrderByLabelAsc(String projectId);
    List<BusinessMetric> findByProjectIdInOrderByLabelAsc(Collection<String> projectIds);
    Optional<BusinessMetric> findByProjectIdAndLabel(String projectId, String label);
    void deleteByProjectIdAndLabel(String projectId, String label);
}
