package dev.anlyzr.domain.subscription;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface StripeEventRepository extends JpaRepository<StripeEventRecord, String> {
    Optional<StripeEventRecord> findById(String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(
            value = "UPDATE stripe_events SET status = 'PROCESSING', event_type = :eventType, error_message = NULL WHERE id = :id AND status = 'FAILED'",
            nativeQuery = true
    )
    int claimFailedEvent(@Param("id") String id, @Param("eventType") String eventType);
}
