package dev.analyzr.domain.prospect;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ProspectRepository extends JpaRepository<Prospect, String> {
    List<Prospect> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<Prospect> findByIdAndProjectId(String id, String projectId);
    List<Prospect> findByIdInAndProjectId(List<String> ids, String projectId);
}
