package dev.analyzr.domain.metric;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface BusinessMetricRepository extends JpaRepository<BusinessMetric, String> {
    List<BusinessMetric> findByProjectIdOrderByLabelAsc(String projectId);
    Optional<BusinessMetric> findByProjectIdAndLabel(String projectId, String label);
    void deleteByProjectIdAndLabel(String projectId, String label);
}
