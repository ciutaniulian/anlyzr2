package dev.analyzr.domain.branch;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface BranchRepository extends JpaRepository<Branch, String> {
    List<Branch> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<Branch> findByIdAndProjectId(String id, String projectId);
}
