package dev.anlyzr.domain.outreach;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface DeliveryLogRepository extends JpaRepository<DeliveryLog, String> {

    List<DeliveryLog> findByCampaignIdOrderByCreatedAtDesc(String campaignId);

    @Query("SELECT d FROM DeliveryLog d WHERE d.campaignId = :campaignId ORDER BY d.createdAt DESC")
    List<DeliveryLog> findPageByCampaignIdOrderByCreatedAtDesc(@Param("campaignId") String campaignId, Pageable pageable);

    @Query("SELECT d FROM DeliveryLog d WHERE d.campaignId = :campaignId " +
           "AND LOWER(d.toEmail) = LOWER(:toEmail) " +
           "AND d.status NOT IN ('queued', 'failed') " +
           "ORDER BY d.createdAt DESC")
    List<DeliveryLog> findDeliveredByCampaignIdAndToEmailIgnoreCase(
            @Param("campaignId") String campaignId,
            @Param("toEmail") String toEmail,
            Pageable pageable);

    /** IDs only: do not load queued entities into the persistence context before taking the row lock. */
    @Query("SELECT d.id FROM DeliveryLog d WHERE d.campaignId = :campaignId AND d.status = 'queued' ORDER BY d.createdAt DESC")
    List<String> findQueuedIdsByCampaignId(@Param("campaignId") String campaignId, Pageable pageable);

    default List<String> findQueuedIdsByCampaignId(String campaignId) {
        return findQueuedIdsByCampaignId(campaignId, org.springframework.data.domain.PageRequest.of(0, 200));
    }

    @Query("SELECT d FROM DeliveryLog d WHERE d.status = 'queued' AND d.attemptCount < :maxAttempts " +
           "AND (:afterId IS NULL OR d.id > :afterId) ORDER BY d.id")
    List<DeliveryLog> findQueuedForRetry(@Param("maxAttempts") int maxAttempts,
                                          @Param("afterId") String afterId, Pageable page);

    @Query("SELECT d.id FROM DeliveryLog d WHERE d.status = 'sending' AND d.lastAttemptedAt < :before ORDER BY d.lastAttemptedAt, d.id")
    List<String> findStaleSendingIds(@Param("before") Instant before, Pageable page);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM DeliveryLog d WHERE d.id = :id")
    Optional<DeliveryLog> findByIdForUpdate(@Param("id") String id);

    Optional<DeliveryLog> findByIdempotencyKey(String idempotencyKey);

    long countByCampaignIdAndStatus(String campaignId, DeliveryLog.Status status);

    /** Count emails sent from a project within a time window (for rate limiting). */
    @Query("SELECT COUNT(d) FROM DeliveryLog d WHERE d.projectId = :projectId " +
           "AND d.status IN ('sent', 'opened', 'clicked') " +
           "AND d.lastAttemptedAt >= :since")
    long countRecentSentByProject(@Param("projectId") String projectId,
                                  @Param("since") Instant since);

    /** Find delivery logs eligible for retry: failed but below max attempts. */
    @Query("SELECT d FROM DeliveryLog d WHERE d.projectId = :projectId " +
           "AND d.status = 'failed' AND d.attemptCount < :maxAttempts")
    List<DeliveryLog> findRetryableByProject(@Param("projectId") String projectId,
                                              @Param("maxAttempts") int maxAttempts);

    List<DeliveryLog> findByProjectIdAndStatus(String projectId, DeliveryLog.Status status);
}
