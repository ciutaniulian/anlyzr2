package dev.analyzr.domain.evidence;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HypothesisEvidenceLinkRepository extends JpaRepository<HypothesisEvidenceLink, HypothesisEvidenceLinkId> {
    List<HypothesisEvidenceLink> findByHypothesisId(String hypothesisId);
    List<HypothesisEvidenceLink> findByEvidenceId(String evidenceId);
    boolean existsByHypothesisIdAndEvidenceId(String hypothesisId, String evidenceId);
}
