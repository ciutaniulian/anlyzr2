package dev.anlyzr.domain.outreach;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OutreachMessageRepository extends JpaRepository<OutreachMessage, String> {
    List<OutreachMessage> findByProjectIdOrderByCreatedAtDesc(String projectId);
    List<OutreachMessage> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
    Optional<OutreachMessage> findByIdAndProjectId(String id, String projectId);
    List<OutreachMessage> findByProjectIdAndProspectId(String projectId, String prospectId);
    List<OutreachMessage> findByProjectIdAndCampaignId(String projectId, String campaignId);
    boolean existsByProjectIdAndProspectIdAndReviewStateIn(String projectId, String prospectId, List<String> states);
}
