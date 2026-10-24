package dev.anlyzr.api.team;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface TeamRoleRepository extends JpaRepository<TeamRole, String> {
    List<TeamRole> findByOwnerUserIdOrderByName(String ownerUserId);
    Optional<TeamRole> findByIdAndOwnerUserId(String id, String ownerUserId);
}
