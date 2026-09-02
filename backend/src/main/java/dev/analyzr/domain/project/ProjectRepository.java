package dev.analyzr.domain.project;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, String> {
    List<Project> findByUserIdOrderByCreatedAtDesc(String userId);
    List<Project> findByUserIdAndIsArchivedFalseOrderByCreatedAtDesc(String userId);
    Optional<Project> findByIdAndUserId(String id, String userId);
    boolean existsByIdAndUserId(String id, String userId);
}
