package dev.anlyzr.domain.project;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProjectRepository extends JpaRepository<Project, String> {
    List<Project> findByUserIdOrderByCreatedAtDesc(String userId);
    List<Project> findByUserIdAndIsArchivedFalseOrderByCreatedAtDesc(String userId);
    List<Project> findByUserIdInOrderByCreatedAtDesc(Collection<String> userIds, Pageable pageable);
    List<Project> findByUserIdInAndIsArchivedFalseOrderByCreatedAtDesc(Collection<String> userIds, Pageable pageable);
    Optional<Project> findByIdAndUserId(String id, String userId);
    boolean existsByIdAndUserId(String id, String userId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Project p where p.id = :id")
    Optional<Project> findByIdForUpdate(@Param("id") String id);
}
