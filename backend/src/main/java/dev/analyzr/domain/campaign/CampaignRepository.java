package dev.analyzr.domain.campaign;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface CampaignRepository extends JpaRepository<Campaign, String> {
    List<Campaign> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<Campaign> findByIdAndProjectId(String id, String projectId);
}
