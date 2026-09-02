package dev.analyzr.validation.scoring;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ValidationScorerTest {
    private ValidationScorer.Inputs inputs(boolean observed, boolean contradiction) {
        return new ValidationScorer.Inputs(80, 80, 80, 80, 80, 80, observed, contradiction);
    }

    @Test void observedEvidenceStillNeedsHumanApproval() {
        var result = ValidationScorer.evaluate(inputs(true, false));
        assertEquals(80, result.total());
        assertEquals("validated_pending_approval", result.verdict());
    }

    @Test void withoutObservedEvidenceVerdictIsCapped() {
        assertEquals("ready_to_test", ValidationScorer.evaluate(inputs(false, false)).verdict());
    }

    @Test void contradictionAndCriticalFloorBlockReadiness() {
        assertEquals("blocked", ValidationScorer.evaluate(inputs(true, true)).verdict());
        var weak = new ValidationScorer.Inputs(80, 39, 80, 80, 80, 80, true, false);
        assertEquals("research_more", ValidationScorer.evaluate(weak).verdict());
    }

    @Test void rejectsInvalidScores() {
        var bad = new ValidationScorer.Inputs(-1, 80, 80, 80, 80, 80, true, false);
        assertThrows(IllegalArgumentException.class, () -> ValidationScorer.evaluate(bad));
    }
}
