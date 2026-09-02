package dev.analyzr.api.project;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

public class ProjectDtos {

    public record ProjectDraftReq(
            String idea,
            String targetCustomer,
            String categoryHint
    ) {}

    public record UpdateProjectReq(
            String name,
            String originalIdea,
            String targetCustomer,
            String stage
    ) {}

    public record CreateHypothesisReq(
            String category,
            String statement,
            String targetCustomer,
            String unresolvedQuestion,
            String initialStatus
    ) {}

    public record UpdateHypothesisReq(
            String category,
            String statement,
            String targetCustomer,
            String unresolvedQuestion,
            String status
    ) {}

    public record RecordDecisionReq(
            String decision,
            String reason,
            String strongestSupport,
            String strongestContradiction,
            String biggestUnknown,
            String nextRecommendedAction
    ) {}

    public record AddEvidenceReq(
            String claimText,
            String dimension,
            String summary,
            String sourceTitle,
            String sourceType,
            String sourcePublisher,
            String sourceUrl,
            String status,
            String strength,
            String hypothesisId,
            String relationship
    ) {}

    public record CreateExperimentReq(
            String hypothesisId,
            String type,
            String hypothesis,
            String method,
            String audience,
            String expectedOutcome,
            String targetMetricLabel,
            String targetMetricValue,
            String status
    ) {}

    public record UpdateExperimentReq(
            String hypothesis,
            String method,
            String audience,
            String expectedOutcome,
            String targetMetricLabel,
            String targetMetricValue
    ) {}

    public record RecordExperimentReq(
            String actualOutcome,
            String status,
            String interpretation,
            String generatedClaimText,
            String dimension,
            String evidenceStrength
    ) {}

    public record CreateBranchReq(
            String name,
            String parentBranchId,
            String reason,
            List<String> assumptionsChanged,
            String changedTargetCustomer,
            String changedValueProposition,
            String unresolvedQuestion,
            String intendedExperiment
    ) {}

    public record UpdateBranchReq(
            String name,
            String reason,
            List<String> assumptionsChanged,
            String changedTargetCustomer,
            String changedValueProposition,
            String unresolvedQuestion,
            String intendedExperiment
    ) {}

    public record BulkUpdateProspectsReq(
            List<String> prospectIds,
            String action,
            String campaignId
    ) {}

    public record SaveOutreachMessageReq(
            String id,
            String prospectId,
            String campaignId,
            String subject,
            String body,
            String reviewState,
            String riskReason
    ) {}

    public record ReplyReq(
            String label,
            String quote,
            String prospectId
    ) {}

    public record RecordRepliesReq(
            List<ReplyReq> replies
    ) {}

    public record LandingMetricsReq(
            int visitors,
            int signups,
            String claimText,
            String status,
            String dimension,
            String notes
    ) {}

    public record RecordMetricReq(
            String label,
            String value,
            String state
    ) {}

    public record StartAutonomousReq(
            String goal,
            int maxIterations,
            String constraints
    ) {}

    public record CreateMarketingIterationReq(
            String headline,
            String newHypothesis,
            String newPositioning,
            String previousMessage,
            String valueProposition,
            String cta,
            String channel,
            String expectedEffect,
            Boolean createExperiment
    ) {}

    public record CheckoutReq(
            String tier,
            String interval
    ) {}

    // Response DTO matching BusinessProject
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BusinessProjectDto(
            String id,
            String name,
            String originalIdea,
            String targetCustomer,
            HypothesisDto currentHypothesis,
            List<HypothesisDto> hypotheses,
            String stage,
            String decision,
            DecisionProvenanceDto decisionProvenance,
            String recommendedDecision,
            DecisionProvenanceDto recommendedProvenance,
            String userDecision,
            DecisionProvenanceDto userDecisionProvenance,
            int confidence,
            List<EvidenceScoreDto> evidenceStrength,
            String health,
            ValidationRouteDto validationRoute,
            MarketAnalysisDto market,
            CustomerAnalysisDto customer,
            List<CompetitorDto> competitors,
            List<RiskDto> risks,
            EconomicsDto economics,
            List<ClaimDto> claims,
            List<EvidenceDto> evidence,
            List<SourceDto> sources,
            List<ExperimentDto> experiments,
            List<LandingPageDto> landingPages,
            IcpProfileDto icp,
            List<ProspectDto> prospects,
            List<OutreachMessageDto> outreachMessages,
            List<CampaignDto> campaigns,
            List<ReplyInsightDto> replyInsights,
            List<BranchDto> branches,
            List<AutonomousRunDto> autonomousRuns,
            List<MarketingIterationDto> marketingIterations,
            List<MetricDto> metrics,
            List<TimelineEventDto> timeline,
            String updatedAt,
            Boolean isArchived,
            String archivedAt,
            boolean synthetic
    ) {}

    public record HypothesisDto(
            String id,
            String projectId,
            String category,
            String statement,
            String targetCustomer,
            String status,
            int confidence,
            List<String> supportingEvidenceIds,
            List<String> contradictingEvidenceIds,
            List<String> relatedExperimentIds,
            String unresolvedQuestion,
            String changedFromParent,
            String createdAt,
            String updatedAt
    ) {}

    public record DecisionProvenanceDto(
            String verdictReason,
            String strongestSupport,
            String strongestContradiction,
            String biggestUnknown,
            String nextRecommendedAction
    ) {}

    public record EvidenceScoreDto(
            String dimension,
            int score,
            List<String> evidenceIds,
            String unresolvedQuestion
    ) {}

    public record ValidationRouteDto(
            String category,
            String label,
            String strategy,
            List<String> recommendedTests
    ) {}

    public record MarketAnalysisDto(
            String description,
            String maturity,
            String trendDirection,
            List<String> signals,
            List<String> risks,
            int segmentAttractiveness,
            List<String> unresolvedQuestions
    ) {}

    public record CustomerAnalysisDto(
            String icp,
            List<String> pains,
            List<String> alternatives,
            String urgency,
            String buyer,
            String user,
            String willingnessToPay,
            List<String> buyingTriggers,
            List<String> objections
    ) {}

    public record CompetitorDto(
            String id,
            String name,
            String positioning,
            List<String> features,
            List<String> strengths,
            List<String> weaknesses,
            String pricing,
            String targetCustomer,
            int overlap,
            String threatLevel,
            List<String> differentiationOpportunities,
            String dataStatus
    ) {}

    public record RiskDto(
            String id,
            String category,
            String title,
            String severity,
            String likelihood,
            List<String> evidenceIds,
            String mitigation,
            String status
    ) {}

    public record EconomicsDto(
            List<String> pricingHypotheses,
            String estimatedCac,
            String estimatedLtv,
            String grossMarginAssumption,
            String paybackAssumption,
            String usageCost,
            List<String> willingnessToPaySignals
    ) {}

    public record ClaimDto(
            String id,
            String projectId,
            String text,
            String assumptionType,
            int confidence,
            String status,
            List<String> evidenceIds
    ) {}

    public record EvidenceDto(
            String id,
            String projectId,
            String claimId,
            String summary,
            String sourceId,
            String status,
            String strength,
            String dimension,
            String capturedAt
    ) {}

    public record SourceDto(
            String id,
            String projectId,
            String title,
            String type,
            String publisher,
            String url,
            String status,
            String note,
            String capturedAt
    ) {}

    public record ExperimentDto(
            String id,
            String projectId,
            String type,
            String status,
            String hypothesis,
            String method,
            String audience,
            String expectedOutcome,
            String actualOutcome,
            String startDate,
            List<MetricDto> metrics,
            List<String> evidenceGenerated,
            String interpretation,
            String decision
    ) {}

    public record LandingPageDto(
            String id,
            String projectId,
            String slug,
            String hypothesisId,
            String hypothesis,
            String audience,
            String headline,
            String subheadline,
            String valueProposition,
            List<String> valuePropBullets,
            String cta,
            List<String> trustElements,
            String trustDisclaimerText,
            String pricingSignal,
            String successCriteria,
            String state,
            int visitorCount,
            int ctaClickCount,
            int signupCount,
            String publishedAt
    ) {}

    public record IcpProfileDto(
            List<String> industries,
            String companySize,
            String geography,
            String revenueRange,
            List<String> technologySignals,
            List<String> triggerSignals,
            String likelyPain,
            String buyerRole
    ) {}

    public record ProspectDto(
            String id,
            String projectId,
            String company,
            String website,
            String industry,
            String location,
            String employeeCount,
            int fitScore,
            String reasonForFit,
            String probablePain,
            String suggestedBuyer,
            List<ContactDto> contacts,
            String state,
            String verificationState
    ) {}

    public record ContactDto(
            String id,
            String name,
            String role,
            String confidence
    ) {}

    public record CampaignDto(
            String id,
            String projectId,
            String name,
            String target,
            String painHypothesis,
            String valueProposition,
            String ask,
            String tone,
            int batchSize,
            List<String> exclusions,
            String status,
            List<String> readyProspectIds,
            List<String> needsReviewProspectIds,
            List<String> rejectedProspectIds
    ) {}

    public record OutreachMessageDto(
            String id,
            String projectId,
            String prospectId,
            String campaignId,
            String subject,
            String body,
            String reviewState,
            String riskReason
    ) {}

    public record ReplyInsightDto(
            String id,
            String label,
            int count,
            String evidenceId
    ) {}

    public record BranchDto(
            String id,
            String projectId,
            String parentBranchId,
            String name,
            String reason,
            List<String> assumptionsChanged,
            String changedTargetCustomer,
            String changedValueProposition,
            String unresolvedQuestion,
            String intendedExperiment,
            String verdict,
            String status,
            int confidence,
            String createdAt
    ) {}

    public record AutonomousRunDto(
            String id,
            String projectId,
            String status,
            String goal,
            int maxIterations,
            String constraints,
            int currentIteration,
            String currentStage,
            String createdAt,
            String completedAt,
            List<String> branchIds,
            String summary,
            String unresolvedRisk,
            String recommendedNextAction,
            String recommendedDecision,
            String recommendedNextExperiment,
            String evidenceStatus
    ) {}

    public record MarketingIterationDto(
            String id,
            String projectId,
            String previousMessage,
            String newHypothesis,
            String newPositioning,
            String headline,
            String valueProposition,
            String cta,
            String channel,
            String expectedEffect,
            String performance,
            String conclusion
    ) {}

    public record MetricDto(
            String label,
            String value,
            String state
    ) {}

    public record TimelineEventDto(
            String id,
            String projectId,
            String timestamp,
            String label,
            String detail,
            String type
    ) {}

    public record PublicValidationPageDto(
            LandingPageDto page,
            String projectName,
            String targetCustomer
    ) {}
}
