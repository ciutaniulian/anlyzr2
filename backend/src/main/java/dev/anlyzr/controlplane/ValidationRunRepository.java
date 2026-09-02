package dev.analyzr.controlplane;
import org.springframework.data.jpa.repository.JpaRepository; import java.util.Optional;
public interface ValidationRunRepository extends JpaRepository<ValidationRun,String> { Optional<ValidationRun> findByIdAndUserIdAndProjectId(String id,String userId,String projectId); Optional<ValidationRun> findByUserIdAndIdempotencyKey(String userId,String idempotencyKey); }
