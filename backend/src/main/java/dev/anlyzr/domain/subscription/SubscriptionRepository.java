package dev.anlyzr.domain.subscription;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, String> {
    @org.springframework.data.jpa.repository.Query(value = "SELECT id FROM users WHERE id = :userId FOR UPDATE", nativeQuery = true)
    String lockOwner(@org.springframework.data.repository.query.Param("userId") String userId);
    Optional<Subscription> findByUserId(String userId);
    List<Subscription> findByUserIdIn(Collection<String> userIds);
    @org.springframework.data.jpa.repository.Query(value = "SELECT * FROM subscriptions WHERE user_id = :userId FOR UPDATE", nativeQuery = true)
    Optional<Subscription> findByUserIdForUpdate(@org.springframework.data.repository.query.Param("userId") String userId);
    Optional<Subscription> findByStripeCustomerId(String stripeCustomerId);
    Optional<Subscription> findByStripeSubscriptionId(String stripeSubscriptionId);
}
