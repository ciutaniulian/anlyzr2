package dev.anlyzr.mcp;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;
import java.time.Instant;
import java.util.List;

public interface McpAuditEventRepository extends JpaRepository<McpAuditEvent, String> {
    List<McpAuditEvent> findByUserIdOrderByCreatedAtAsc(String userId);

    @Query("select e.id from McpAuditEvent e where e.createdAt < :cutoff order by e.createdAt, e.id")
    List<String> findExpiredIds(@Param("cutoff") Instant cutoff, Pageable page);
}
