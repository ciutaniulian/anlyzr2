package dev.anlyzr.mcp;

import dev.anlyzr.api.project.ProjectDtos.*;

import java.math.BigDecimal;
import java.util.*;

/** Evaluates one project snapshot without I/O. Only the selected page contributes to the verdict. */
final class ExperimentPulse {

    private ExperimentPulse() {}

    static Map<String, Object> evaluate(BusinessProjectDto project, String experimentId) {
        ExperimentDto targetExp = selectExperiment(project.experiments(), experimentId);
        String linkedHypId = targetExp == null ? null : targetExp.hypothesisId();
        LandingPageDto targetPage = selectPage(project.landingPages(), targetExp);

        int visitors = targetPage != null ? targetPage.visitorCount() : 0;
        int signups = targetPage != null ? targetPage.signupCount() : 0;
        int ctaClicks = targetPage != null ? targetPage.ctaClickCount() : 0;
        int ctaSubmissions = Math.max(signups, ctaClicks);
        double conversionRatePercent = visitors > 0
                ? Math.round(((ctaSubmissions * 100.0) / visitors) * 10.0) / 10.0
                : 0.0;
        String conversionRate = String.format(Locale.US, "%.1f%%", conversionRatePercent);
        boolean published = targetPage != null && isPagePublished(targetPage);
        String slug = targetPage != null ? targetPage.slug() : null;
        String publicUrl = (slug != null && !slug.isBlank()) ? "/v/" + slug : null;

        Evidence evidence = classifyEvidence(project);
        var outreachReplies = summarizeReplies(project.replyInsights());
        Decision decision = decide(targetExp, visitors, ctaSubmissions, conversionRatePercent,
                conversionRate, project.confidence(), evidence.synthetic().size());

        Map<String, Object> telemetry = new LinkedHashMap<>();
        telemetry.put("visitors", visitors);
        telemetry.put("ctaSubmissions", ctaSubmissions);
        telemetry.put("signups", signups);
        telemetry.put("ctaClicks", ctaClicks);
        telemetry.put("conversionRate", conversionRate);
        telemetry.put("conversionRatePercent", conversionRatePercent);
        telemetry.put("published", published);
        telemetry.put("publicUrl", publicUrl);
        telemetry.put("slug", slug);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("projectId", project.id());
        result.put("experimentId", targetExp != null ? targetExp.id() : null);
        result.put("hypothesisId", linkedHypId != null ? linkedHypId : (targetPage != null ? targetPage.hypothesisId() : null));
        result.putAll(telemetry);
        result.put("telemetry", telemetry);
        result.put("outreachReplies", outreachReplies);
        result.put("outreachReplyCount", outreachReplies.get("totalReplies"));
        result.put("evidenceBreakdown", evidence.breakdown());
        result.put("observedEvidenceCount", evidence.observed().size());
        result.put("syntheticEvidenceCount", evidence.synthetic().size());
        result.put("certaintyScore", decision.score());
        result.put("updatedCertaintyScore", decision.score());
        result.put("currentVerdict", decision.recommendation());
        result.put("verdict", decision.recommendation());
        result.put("recommendedVerdict", decision.recommendation());
        result.put("buildUnlocked", decision.buildUnlocked());
        result.put("evaluation", decision.evaluation());
        return result;
    }

    private static ExperimentDto selectExperiment(List<ExperimentDto> experiments, String id) {
        if (experiments == null) experiments = List.of();
        ExperimentDto best = null;
        int bestRank = 0;
        for (ExperimentDto experiment : experiments) {
            if (id != null) {
                if (id.equals(experiment.id())) return experiment;
                continue;
            }
            boolean smoke = "landing_page".equalsIgnoreCase(experiment.type())
                    || "smoke_test".equalsIgnoreCase(experiment.type());
            boolean running = "running".equalsIgnoreCase(experiment.status());
            if (smoke && running) return experiment;
            int rank = smoke ? 3 : running ? 2 : 1;
            if (rank > bestRank) {
                best = experiment;
                bestRank = rank;
            }
        }
        if (id != null) throw new McpInvalidParamsException("Experiment not found in project: " + id);
        return best;
    }

    private static LandingPageDto selectPage(List<LandingPageDto> pages, ExperimentDto experiment) {
        if (pages == null) return null;
        // Only a project-wide pulse can use an arbitrary page.
        if (experiment != null && (experiment.hypothesisId() == null || experiment.hypothesisId().isBlank())) {
            return null;
        }
        LandingPageDto fallback = null;
        for (LandingPageDto page : pages) {
            if (page == null || (experiment != null && !experiment.hypothesisId().equals(page.hypothesisId()))) continue;
            if (isPagePublished(page)) return page;
            if (fallback == null) fallback = page;
        }
        return fallback;
    }

    private static boolean isPagePublished(LandingPageDto page) {
        return page != null && ("published".equalsIgnoreCase(page.state()) || "published_mock".equalsIgnoreCase(page.state()));
    }

    private static Map<String, Integer> summarizeReplies(List<ReplyInsightDto> replies) {
        int totalReplies = 0;
        int positiveReplies = 0;
        int objectionReplies = 0;
        if (replies != null) {
            for (ReplyInsightDto ri : replies) {
                if (ri == null) continue;
                totalReplies += ri.count();
                String label = ri.label() != null ? ri.label().toLowerCase(Locale.ROOT) : "";
                switch (label) {
                    case "interview_accepted", "pilot_interest", "positive" -> positiveReplies += ri.count();
                    case "price_concern", "timing_concern", "objection", "negative", "wrong_person" -> objectionReplies += ri.count();
                }
            }
        }
        return Map.of("totalReplies", totalReplies, "positiveReplies", positiveReplies, "objectionReplies", objectionReplies);
    }

    private record Evidence(List<Map<String, Object>> observed, List<Map<String, Object>> synthetic) {
        Map<String, Object> breakdown() {
            return Map.of("observedCount", observed.size(), "syntheticCount", synthetic.size(),
                    "observed", observed, "synthetic", synthetic);
        }
    }

    private static final Set<String> SYNTHETIC_STATUSES = Set.of(
            "candidate", "discovered", "inferred", "synthetic", "retrieved", "ai_inference");

    private static Evidence classifyEvidence(BusinessProjectDto project) {
        Map<String, SourceDto> sourceById = new HashMap<>();
        if (project.sources() != null) {
            for (SourceDto s : project.sources()) {
                if (s != null && s.id() != null) {
                    sourceById.put(s.id(), s);
                }
            }
        }

        List<Map<String, Object>> observedEvidence = new ArrayList<>();
        List<Map<String, Object>> syntheticEvidence = new ArrayList<>();
        if (project.evidence() != null) {
            for (EvidenceDto ev : project.evidence()) {
                if (ev == null) continue;
                SourceDto src = ev.sourceId() != null ? sourceById.get(ev.sourceId()) : null;
                boolean isPublicLandingSource = src != null
                        && ("analytics_event".equalsIgnoreCase(src.type())
                            || (src.url() != null && src.url().startsWith("/v/")));
                String status = ev.status() != null ? ev.status().toLowerCase(Locale.ROOT) : "";
                String summary = ev.summary() != null ? ev.summary() : "";
                String kind = ev.evidenceKind() != null ? ev.evidenceKind().toLowerCase(Locale.ROOT)
                        : (ev.kind() != null ? ev.kind().toLowerCase(Locale.ROOT) : "");
                String prov = ev.provenance() != null ? ev.provenance().toLowerCase(Locale.ROOT) : "";

                boolean isSynthetic = SYNTHETIC_STATUSES.contains(status)
                        || "synthetic".equals(prov)
                        || summary.startsWith("[Candidate AI Inference]")
                        || summary.startsWith("[AI Hypothesis]")
                        || summary.startsWith("[Adversarial Challenge]")
                        || "external_research".equals(kind)
                        || ("assumption".equals(kind) && !isPublicLandingSource);

                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", ev.id());
                item.put("summary", summary);
                item.put("dimension", ev.dimension());
                item.put("status", ev.status());
                item.put("strength", ev.strength());
                item.put("evidenceType", isSynthetic ? "synthetic" : "observed");
                if (isSynthetic) {
                    syntheticEvidence.add(item);
                } else {
                    observedEvidence.add(item);
                }
            }
        }

        return new Evidence(observedEvidence, syntheticEvidence);
    }

    private record Decision(String recommendation, int score, boolean buildUnlocked, Map<String, Object> evaluation) {}

    private static Decision decide(ExperimentDto targetExp, int observedSampleSize, int ctaSubmissions,
                                   double conversionRatePercent, String conversionRate, int confidence, int syntheticCount) {
        var rule = targetExp == null ? null : targetExp.decisionRule();
        int minSampleSize = rule == null || rule.minimumSampleSize() == null ? 50 : rule.minimumSampleSize();
        var threshold = ConversionThreshold.fromExperiment(targetExp);
        BigDecimal successThresholdPct = threshold.percent();
        boolean sampleSizeMet = observedSampleSize >= minSampleSize;
        // Compare counts before rounding the displayed percentage.
        boolean thresholdMet = sampleSizeMet && observedSampleSize > 0 && ctaSubmissions > 0
                && BigDecimal.valueOf(ctaSubmissions * 100L).compareTo(
                        successThresholdPct.multiply(BigDecimal.valueOf(observedSampleSize))) >= 0;

        String recommendation;
        String rationale;
        int updatedCertaintyScore;
        if (!sampleSizeMet) {
            recommendation = "TEST_MORE";
            int base = Math.min(45, confidence);
            int progress = minSampleSize > 0 ? Math.min(15, (int) Math.round((observedSampleSize * 15.0) / minSampleSize)) : 0;
            updatedCertaintyScore = Math.min(60, Math.max(20, base + progress));
            rationale = String.format(Locale.US,
                    "Observed sample size (%d of %d required visitors) is insufficient to unlock BUILD or conclude PIVOT. Current observed conversion is %s (%d CTA submissions). Synthetic evidence (%d items) never unlocks BUILD — continue testing (TEST_MORE).",
                    observedSampleSize, minSampleSize, conversionRate, ctaSubmissions, syntheticCount);
        } else if (thresholdMet) {
            recommendation = "BUILD";
            updatedCertaintyScore = Math.max(75, Math.min(95, 75 + (int) Math.round(Math.min(20.0, conversionRatePercent - successThresholdPct.doubleValue()))));
            rationale = String.format(Locale.US,
                    "Observed sample size (%d >= %d visitors) and observed CTA conversion rate (%s rounded, %s%% threshold, %d CTA submissions) meet predeclared validation criteria with real buyer evidence. BUILD is unlocked.",
                    observedSampleSize, minSampleSize, conversionRate, successThresholdPct, ctaSubmissions);
        } else {
            recommendation = "PIVOT";
            updatedCertaintyScore = 20;
            rationale = String.format(Locale.US,
                    "Observed sample size (%d >= %d visitors) was reached, but observed CTA conversion rate (%s, %d CTA submissions) fell below the %.1f%% threshold. Hypothesis falsified — PIVOT recommended.",
                    observedSampleSize, minSampleSize, conversionRate, ctaSubmissions, successThresholdPct);
        }

        Map<String, Object> evaluation = new LinkedHashMap<>();
        evaluation.put("minimumSampleSize", minSampleSize);
        evaluation.put("observedSampleSize", observedSampleSize);
        evaluation.put("sampleSizeMet", sampleSizeMet);
        evaluation.put("successThreshold", threshold.label());
        evaluation.put("successThresholdPercent", successThresholdPct);
        evaluation.put("observedConversionRate", conversionRate);
        evaluation.put("observedConversionRatePercent", conversionRatePercent);
        evaluation.put("thresholdMet", thresholdMet);
        evaluation.put("buildUnlocked", thresholdMet);
        evaluation.put("recommendation", recommendation);
        evaluation.put("rationale", rationale);

        return new Decision(recommendation, updatedCertaintyScore, thresholdMet, evaluation);
    }
}
