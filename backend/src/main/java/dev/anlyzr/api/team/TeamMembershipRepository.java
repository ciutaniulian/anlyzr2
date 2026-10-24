package dev.anlyzr.api.team;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface TeamMembershipRepository extends JpaRepository<TeamMembership, String> {
    Optional<TeamMembership> findByOwnerUserIdAndMemberUserId(String ownerUserId, String memberUserId);
    List<TeamMembership> findByOwnerUserId(String ownerUserId);
    List<TeamMembership> findByMemberUserId(String memberUserId);
    void deleteByOwnerUserIdAndMemberUserId(String ownerUserId, String memberUserId);
}
