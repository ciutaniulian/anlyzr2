package dev.anlyzr.domain.campaign;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface CampaignRepository extends JpaRepository<Campaign, String> {
    @Override
    @EntityGraph(attributePaths = {"readyProspectIds", "needsReviewProspectIds", "rejectedProspectIds", "exclusions"})
    Optional<Campaign> findById(String id);

    @EntityGraph(attributePaths = {"readyProspectIds", "needsReviewProspectIds", "rejectedProspectIds", "exclusions"})
    List<Campaign> findByProjectIdOrderByCreatedAtDesc(String projectId);

    List<Campaign> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
    Optional<Campaign> findByIdAndProjectId(String id, String projectId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Campaign c WHERE c.id = :id")
    Optional<Campaign> findByIdForUpdate(@Param("id") String id);
}
