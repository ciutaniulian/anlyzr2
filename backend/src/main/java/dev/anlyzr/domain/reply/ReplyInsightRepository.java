package dev.anlyzr.domain.reply;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ReplyInsightRepository extends JpaRepository<ReplyInsight, String> {
    List<ReplyInsight> findByProjectId(String projectId);
    List<ReplyInsight> findByProjectIdIn(Collection<String> projectIds);
    Optional<ReplyInsight> findByProjectIdAndLabel(String projectId, String label);
}
