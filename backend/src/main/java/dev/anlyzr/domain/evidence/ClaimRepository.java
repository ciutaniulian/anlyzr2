package dev.anlyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ClaimRepository extends JpaRepository<Claim, String> {
    List<Claim> findByProjectId(String projectId);
    List<Claim> findByProjectIdIn(Collection<String> projectIds);
    Optional<Claim> findByProjectIdAndText(String projectId, String text);
}
