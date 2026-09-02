package dev.analyzr.validation.scoring;

import java.util.List;

/** Deterministic scoring and release gates; AI may supply evidence, never the score. */
public final class ValidationScorer {
    private ValidationScorer() {}

    public record Inputs(
            int problemSeverity, int demandBehavior, int willingnessToPay,
            int distribution, int feasibilityEconomics, int evidenceQuality,
            boolean hasObservedEvidence, boolean unresolvedCriticalContradiction
    ) {}

    public record Result(int total, String verdict, List<String> gates) {}

    public static Result evaluate(Inputs in) {
        validate(in);
        int total = (int) Math.round(
                in.problemSeverity() * .20 + in.demandBehavior() * .25 +
                in.willingnessToPay() * .20 + in.distribution() * .15 +
                in.feasibilityEconomics() * .10 + in.evidenceQuality() * .10);
        boolean criticalFloor = in.problemSeverity() < 40 || in.demandBehavior() < 40
                || in.willingnessToPay() < 40 || in.distribution() < 40
                || in.feasibilityEconomics() < 40 || in.evidenceQuality() < 40;
        if (in.unresolvedCriticalContradiction()) {
            return new Result(total, "blocked", List.of("Resolve critical contradictions before a verdict."));
        }
        if (criticalFloor) {
            return new Result(total, "research_more", List.of("Every critical score dimension must be at least 40%."));
        }
        if (total < 60) {
            return new Result(total, "research_more", List.of("Overall score is below the 60% readiness threshold."));
        }
        if (!in.hasObservedEvidence()) {
            return new Result(total, "ready_to_test", List.of("Observed behavioural evidence is required before validation or handoff."));
        }
        return new Result(total, "validated_pending_approval", List.of("A human approval is required before implementation handoff."));
    }

    private static void validate(Inputs in) {
        for (int score : List.of(in.problemSeverity(), in.demandBehavior(), in.willingnessToPay(),
                in.distribution(), in.feasibilityEconomics(), in.evidenceQuality())) {
            if (score < 0 || score > 100) throw new IllegalArgumentException("Scores must be between 0 and 100.");
        }
    }
}
