package dev.analyzr.domain.evidence;

import jakarta.persistence.*;

@Entity
@Table(name = "hypothesis_evidence_links")
@IdClass(HypothesisEvidenceLinkId.class)
public class HypothesisEvidenceLink {
    @Id
    @Column(name = "hypothesis_id")
    private String hypothesisId;

    @Id
    @Column(name = "evidence_id")
    private String evidenceId;

    @Column(nullable = false)
    private String relationship = "supports";

    public String getHypothesisId() { return hypothesisId; }
    public void setHypothesisId(String hypothesisId) { this.hypothesisId = hypothesisId; }
    public String getEvidenceId() { return evidenceId; }
    public void setEvidenceId(String evidenceId) { this.evidenceId = evidenceId; }
    public String getRelationship() { return relationship; }
    public void setRelationship(String relationship) { this.relationship = relationship; }
}
