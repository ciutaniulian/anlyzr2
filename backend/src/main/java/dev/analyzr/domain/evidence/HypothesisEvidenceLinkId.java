package dev.analyzr.domain.evidence;

import java.io.Serializable;
import java.util.Objects;

public class HypothesisEvidenceLinkId implements Serializable {
    private String hypothesisId;
    private String evidenceId;

    public HypothesisEvidenceLinkId() {}
    public HypothesisEvidenceLinkId(String hypothesisId, String evidenceId) {
        this.hypothesisId = hypothesisId;
        this.evidenceId = evidenceId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof HypothesisEvidenceLinkId that)) return false;
        return Objects.equals(hypothesisId, that.hypothesisId) && Objects.equals(evidenceId, that.evidenceId);
    }

    @Override
    public int hashCode() { return Objects.hash(hypothesisId, evidenceId); }

    public String getHypothesisId() { return hypothesisId; }
    public void setHypothesisId(String hypothesisId) { this.hypothesisId = hypothesisId; }
    public String getEvidenceId() { return evidenceId; }
    public void setEvidenceId(String evidenceId) { this.evidenceId = evidenceId; }
}
