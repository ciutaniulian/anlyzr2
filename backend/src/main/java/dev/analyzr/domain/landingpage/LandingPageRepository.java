package dev.analyzr.domain.landingpage;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface LandingPageRepository extends JpaRepository<LandingPage, String> {
    List<LandingPage> findByProjectIdOrderByCreatedAtDesc(String projectId);
    Optional<LandingPage> findByIdAndProjectId(String id, String projectId);
    Optional<LandingPage> findBySlugAndState(String slug, String state);
    Optional<LandingPage> findBySlug(String slug);
}
