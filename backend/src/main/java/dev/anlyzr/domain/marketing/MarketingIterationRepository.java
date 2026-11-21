package dev.anlyzr.domain.marketing;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;

public interface MarketingIterationRepository extends JpaRepository<MarketingIteration, String> {
    List<MarketingIteration> findByProjectIdOrderByCreatedAtDesc(String projectId);
    List<MarketingIteration> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
}
