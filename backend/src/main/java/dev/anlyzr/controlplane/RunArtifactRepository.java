package dev.anlyzr.controlplane;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Collection;
import java.util.List;

public interface RunArtifactRepository extends JpaRepository<RunArtifact,String> {
    List<RunArtifact> findByRunIdOrderByCreatedAtAsc(String runId);
    List<RunArtifact> findByRunIdInOrderByCreatedAtAsc(Collection<String> runIds);
}
