package dev.anlyzr.domain.landingpage;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PublicCtaSubmissionRepository extends JpaRepository<PublicCtaSubmission, String> {
    List<PublicCtaSubmission> findByPageId(String pageId);
    List<PublicCtaSubmission> findByPageIdOrderByCreatedAtDesc(String pageId, Pageable pageable);
}
