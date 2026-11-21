package dev.anlyzr.domain.timeline;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;

public interface TimelineRepository extends JpaRepository<TimelineEvent, String> {
    List<TimelineEvent> findByProjectIdOrderByTimestampDesc(String projectId);
    List<TimelineEvent> findByProjectIdInOrderByTimestampDesc(Collection<String> projectIds);
}
