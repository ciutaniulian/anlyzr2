package dev.anlyzr.domain.prospect;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProspectRepository extends JpaRepository<Prospect, String> {
    List<Prospect> findByProjectIdOrderByCreatedAtDesc(String projectId);
    List<Prospect> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
    Optional<Prospect> findByIdAndProjectId(String id, String projectId);
    List<Prospect> findByIdInAndProjectId(List<String> ids, String projectId);

    @Query("SELECT p FROM Prospect p WHERE LOWER(p.recipientEmail) = :email")
    List<Prospect> findByRecipientEmailIgnoreCase(@Param("email") String email);
}
