package dev.anlyzr.api.team;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface TeamInvitationRepository extends JpaRepository<TeamInvitation, String> {
    List<TeamInvitation> findByOwnerUserIdOrderByCreatedAtDesc(String ownerUserId);
    List<TeamInvitation> findByEmailAndStatusOrderByCreatedAtDesc(String email, String status);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<TeamInvitation> findByIdAndOwnerUserId(String id, String ownerUserId);
    Optional<TeamInvitation> findByTokenHash(String tokenHash);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<TeamInvitation> findByOwnerUserIdAndEmailAndStatus(String ownerUserId, String email, String status);
    @Query("select count(i) from TeamInvitation i where i.ownerUserId = :ownerId and i.createdAt > :after and i.status <> 'delivery_failed'")
    long countIssuedSince(String ownerId, Instant after);

    @Modifying
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    @Query("update TeamInvitation i set i.status = 'delivery_failed' where i.id = :id and i.status = 'pending'")
    int markDeliveryFailed(String id);
}
