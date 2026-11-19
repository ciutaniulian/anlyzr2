package dev.anlyzr.api.project;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.util.List;

public class ProjectDtos {

    public record ProjectDraftReq(
            String idea,
            String targetCustomer,
            String categoryHint,
            String subjectType,
            String analysisGoal,
            String primaryGoal,
            String businessName,
            String website,
            String description,
            String geography,
            String workspaceOwnerId
    ) {
        public ProjectDraftReq(String idea, String targetCustomer, String categoryHint) {
            this(idea, targetCustomer, categoryHint, null, null, null, null, null, null, null, null);
        }

        public ProjectDraftReq(String idea, String targetCustomer, String categoryHint, String subjectType,
                               String analysisGoal, String website, String description, String geography) {
            this(idea, targetCustomer, categoryHint, subjectType, analysisGoal, null, null, website, description, geography, null);
        }

        public ProjectDraftReq(String idea, String targetCustomer, String categoryHint, String subjectType,
                               String analysisGoal, String primaryGoal, String businessName, String website,
                               String description, String geography) {
            this(idea, targetCustomer, categoryHint, subjectType, analysisGoal, primaryGoal, businessName,
                    website, description, geography, null);
        }
    }

    public record UpdateProjectReq(
            String name,
            String originalIdea,
            String targetCustomer,
            String stage,
            String subjectType,
            String analysisGoal,
            String website,
            String description,
            String geography,
            AnalysisContextDto analysisContext
    ) {
        public UpdateProjectReq(String name, String originalIdea, String targetCustomer, String stage) {
            this(name, originalIdea, targetCustomer, stage, null, null, null, null, null, null);
        }
    }

    public record AnalysisContextDto(
            String subjectType,
            String subjectDescription,
            String primaryGoal,
            String businessName,
            String website,
            String geography,
            List<String> userProvidedEvidence,
            List<String> externallyDiscoveredEvidence
    ) {}

    public record CreateHypothesisReq(
            String category,
            String statement,
            String targetCustomer,
            String unresolvedQuestion,
            String initialStatus,
            Boolean riskiest,
            String riskRationale
    ) {
        /** Preserves the public constructor used by existing Java clients. */
        public CreateHypothesisReq(String category, String statement, String targetCustomer,
                                   String unresolvedQuestion, String initialStatus) {
            this(category, statement, targetCustomer, unresolvedQuestion, initialStatus, null, null);
        }
    }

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
            String relationship,
            String evidenceKind
    ) {
        public AddEvidenceReq(String claimText, String dimension, String summary, String sourceTitle,
                              String sourceType, String sourcePublisher, String sourceUrl, String status,
                              String strength, String hypothesisId, String relationship) {
            this(claimText, dimension, summary, sourceTitle, sourceType, sourcePublisher, sourceUrl,
                    status, strength, hypothesisId, relationship, null);
        }
    }

    public record CreateExperimentReq(
            String hypothesisId,
            String type,
            String hypothesis,
            String method,
            String audience,
            String expectedOutcome,
            String targetMetricLabel,
            String targetMetricValue,
            String status,
            String thresholdOperator,
            BigDecimal thresholdValue,
            BigDecimal successThreshold,
            BigDecimal failureThreshold,
            Integer minimumSampleSize,
            String metricUnit
    ) {
        /** Legacy text target remains accepted while callers adopt structured thresholds. */
        public CreateExperimentReq(String hypothesisId, String type, String hypothesis, String method,
                                   String audience, String expectedOutcome, String targetMetricLabel,
                                   String targetMetricValue, String status) {
            this(hypothesisId, type, hypothesis, method, audience, expectedOutcome, targetMetricLabel,
                    targetMetricValue, status, null, null, null, null, null, null);
        }
    }

    public record UpdateExperimentReq(
            String hypothesis,
            String method,
            String audience,
            String expectedOutcome,
            String targetMetricLabel,
            String targetMetricValue,
            BigDecimal successThreshold,
            BigDecimal failureThreshold,
            Integer minimumSampleSize,
            String metricUnit
    ) {
        public UpdateExperimentReq(String hypothesis, String method, String audience,
                                   String expectedOutcome, String targetMetricLabel, String targetMetricValue) {
            this(hypothesis, method, audience, expectedOutcome, targetMetricLabel, targetMetricValue,
                    null, null, null, null);
        }
    }

    public record RecordExperimentReq(
            String actualOutcome,
            String status,
            String interpretation,
            String generatedClaimText,
            String dimension,
            String evidenceStrength,
            BigDecimal actualValue,
            String resultOutcome,
            String decision,
            String rationale,
            String evidenceKind,
            Integer observedSampleSize,
            BigDecimal observedValue,
            String decisionReason,
            String resultEvidenceKind,
            String sourceUrl
    ) {
        public RecordExperimentReq(String actualOutcome, String status, String interpretation,
                                   String generatedClaimText, String dimension, String evidenceStrength) {
            this(actualOutcome, status, interpretation, generatedClaimText, dimension, evidenceStrength,
                    null, null, null, null, null, null, null, null, null, null);
        }
    }

    public record CreateBranchReq(
            String name,
            String parentBranchId,
            String reason,
            List<String> assumptionsChanged,
            String changedTargetCustomer,
            String changedValueProposition,
            String unresolvedQuestion,
            String intendedExperiment,
            Boolean activateImmediately,
            String pivotType
    ) {
        public CreateBranchReq(
                String name,
                String parentBranchId,
                String reason,
                List<String> assumptionsChanged,
                String changedTargetCustomer,
                String changedValueProposition,
                String unresolvedQuestion,
                String intendedExperiment
        ) {
            this(name, parentBranchId, reason, assumptionsChanged, changedTargetCustomer,
                    changedValueProposition, unresolvedQuestion, intendedExperiment, null, null);
        }
    }

    public record UpdateBranchReq(
            String name,
            String reason,
            List<String> assumptionsChanged,
            String changedTargetCustomer,
            String changedValueProposition,
            String unresolvedQuestion,
            String intendedExperiment
    ) {}

    public record PromoteBranchReq(String experimentId, String evidenceId) {}

    public record CreateProspectReq(
            String name,
            String company,
            String role,
            String email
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
            String workspaceOwnerId,
            String effectiveTier,
            String name,
            String originalIdea,
            String targetCustomer,
            String subjectType,
            String analysisGoal,
            String website,
            String description,
            String geography,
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
            List<RiskDto> risks,
            String health,
            ValidationRouteDto validationRoute,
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
            ReplySynthesisDto replySynthesis,
            List<BranchDto> branches,
            List<AutonomousRunDto> autonomousRuns,
            List<MarketingIterationDto> marketingIterations,
            List<MetricDto> metrics,
            List<TimelineEventDto> timeline,
            String updatedAt,
            Boolean isArchived,
            String archivedAt,
            boolean synthetic,
            AnalysisContextDto analysisContext
    ) {}

    public record ReplySynthesisDto(String summary, String ideaAdjustment, int replyCount) {}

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
            String updatedAt,
            boolean riskiest,
            String riskRationale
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

    public record ValidationRouteDto(
            String category,
            String label,
            String strategy,
            List<String> recommendedTests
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
            String capturedAt,
            String evidenceKind,
            String kind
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
            String decision,
            String hypothesisId,
            String targetMetricLabel,
            String targetMetricValue,
            String thresholdOperator,
            BigDecimal thresholdValue,
            BigDecimal actualValue,
            String resultOutcome,
            String rationale,
            String evidenceKind,
            String completedAt,
            ExperimentDecisionRuleDto decisionRule,
            BigDecimal observedValue,
            Integer observedSampleSize,
            String decisionReason,
            String resultEvidenceKind
    ) {}

    public record ExperimentDecisionRuleDto(
            BigDecimal successThreshold,
            BigDecimal failureThreshold,
            Integer minimumSampleSize,
            String unit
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
            String recipientEmail,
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
            String supportingExperimentId,
            String supportingEvidenceId,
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
            String createdAt,
            String pivotType
    ) {
        public BranchDto(
                String id,
                String projectId,
                String parentBranchId,
                String supportingExperimentId,
                String supportingEvidenceId,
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
        ) {
            this(id, projectId, parentBranchId, supportingExperimentId, supportingEvidenceId, name, reason,
                    assumptionsChanged, changedTargetCustomer, changedValueProposition, unresolvedQuestion,
                    intendedExperiment, verdict, status, confidence, createdAt, null);
        }
    }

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
            String targetCustomer,
            String category,
            boolean synthetic
    ) {}

    public record PublicCtaSubmissionDto(
            String id,
            String pageId,
            String email,
            String name,
            String action,
            String notes,
            String createdAt
    ) {}

    /** Returned immediately when a campaign dispatch is triggered. */
    public record DispatchStartedDto(
            String campaignId,
            int queuedCount,
            String status
    ) {}

    /** Per-recipient delivery log entry returned by the delivery status API. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DeliveryLogDto(
            String id,
            String outreachMessageId,
            String toEmail,
            String status,
            String provider,
            int attemptCount,
            String deliveredAt,
            String lastAttemptedAt,
            String errorMessage,
            int openCount,
            int clickCount,
            boolean confirmedNotSent
    ) {}
}
