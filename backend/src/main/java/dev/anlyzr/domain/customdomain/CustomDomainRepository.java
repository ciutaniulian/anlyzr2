package dev.anlyzr.domain.customdomain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CustomDomainRepository extends JpaRepository<CustomDomain, String> {
    Optional<CustomDomain> findByDomain(String domain);

    Optional<CustomDomain> findByDomainAndVerificationStatus(String domain, String verificationStatus);

    List<CustomDomain> findByProjectIdOrderByCreatedAtDesc(String projectId);

    List<CustomDomain> findByProjectIdInOrderByCreatedAtDesc(Collection<String> projectIds);

    Optional<CustomDomain> findByIdAndProjectId(String id, String projectId);

    Optional<CustomDomain> findByLandingPageId(String landingPageId);

    boolean existsByDomain(String domain);

    void deleteByIdAndProjectId(String id, String projectId);
}
