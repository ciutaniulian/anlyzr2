package dev.anlyzr.domain.landingpage;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LandingPageRepository extends JpaRepository<LandingPage, String> {
    List<LandingPage> findByProjectIdOrderByCreatedAtDesc(String projectId);
    List<LandingPage> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);
    Optional<LandingPage> findByIdAndProjectId(String id, String projectId);
    Optional<LandingPage> findBySlugAndState(String slug, String state);
    Optional<LandingPage> findBySlug(String slug);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT lp FROM LandingPage lp WHERE lp.id = :id")
    Optional<LandingPage> findByIdForUpdate(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT lp FROM LandingPage lp WHERE lp.slug = :slug")
    Optional<LandingPage> findBySlugForUpdate(@Param("slug") String slug);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE LandingPage lp SET lp.visitorCount = lp.visitorCount + 1 WHERE lp.id = :id")
    int incrementVisitorCount(@Param("id") String id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE LandingPage lp SET lp.ctaClickCount = lp.ctaClickCount + 1, lp.signupCount = lp.signupCount + :signupDelta WHERE lp.id = :id")
    int incrementConversionCounts(@Param("id") String id, @Param("signupDelta") int signupDelta);
}
