package dev.anlyzr.api.project;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

public class ProjectDtos {

    public record ProjectDraftReq(
            @NotBlank(message = "Idea is required") @Size(max = 5000, message = "Idea must be 5000 characters or fewer") String idea,
            @Size(max = 500) String targetCustomer,
            @Size(max = 100) String categoryHint,
            @Size(max = 50) String subjectType,
            @Size(max = 100) String analysisGoal,
            @Size(max = 100) String primaryGoal,
            @Size(max = 500) String businessName,
            @Size(max = 2000) String website,
            @Size(max = 5000) String description,
            @Size(max = 255) String geography,
            @Size(max = 64) String workspaceOwnerId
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
            @Size(max = 500) String name,
            @Size(max = 5000) String originalIdea,
            @Size(max = 500) String targetCustomer,
            @Size(max = 50) String stage,
            @Size(max = 50) String subjectType,
            @Size(max = 100) String analysisGoal,
            @Size(max = 2000) String website,
            @Size(max = 5000) String description,
            @Size(max = 255) String geography,
            @Valid AnalysisContextDto analysisContext
    ) {
        public UpdateProjectReq(String name, String originalIdea, String targetCustomer, String stage) {
            this(name, originalIdea, targetCustomer, stage, null, null, null, null, null, null);
        }
    }

    public record AnalysisContextDto(
            @Size(max = 50) String subjectType,
            @Size(max = 5000) String subjectDescription,
            @Size(max = 100) String primaryGoal,
            @Size(max = 500) String businessName,
            @Size(max = 2000) String website,
            @Size(max = 255) String geography,
            @Size(max = 100) List<@Size(max = 2000) String> userProvidedEvidence,
            @Size(max = 100) List<@Size(max = 2000) String> externallyDiscoveredEvidence
    ) {}

    public record CreateHypothesisReq(
            @Size(max = 50) String category,
            @NotBlank(message = "Statement is required") @Size(max = 5000) String statement,
            @Size(max = 500) String targetCustomer,
            @Size(max = 2000) String unresolvedQuestion,
            @Size(max = 50) String initialStatus,
            Boolean riskiest,
            @Size(max = 2000) String riskRationale
    ) {
        /** Preserves the public constructor used by existing Java clients. */
        public CreateHypothesisReq(String category, String statement, String targetCustomer,
                                   String unresolvedQuestion, String initialStatus) {
            this(category, statement, targetCustomer, unresolvedQuestion, initialStatus, null, null);
        }
    }

    public record UpdateHypothesisReq(
            @Size(max = 50) String category,
            @Size(max = 5000) String statement,
            @Size(max = 500) String targetCustomer,
            @Size(max = 2000) String unresolvedQuestion,
            @Size(max = 50) String status
    ) {}

    public record UpdateStatusReq(
            @NotBlank(message = "Status is required") @Size(max = 50) String status
    ) {}

    public record RecordDecisionReq(
            @NotBlank(message = "Decision is required") @Size(max = 50) String decision,
            @NotBlank(message = "Reason is required") @Size(max = 5000) String reason,
            @Size(max = 5000) String strongestSupport,
            @Size(max = 5000) String strongestContradiction,
            @Size(max = 5000) String biggestUnknown,
            @Size(max = 5000) String nextRecommendedAction
    ) {}

    public record AddEvidenceReq(
            @NotBlank(message = "Claim text is required") @Size(max = 5000) String claimText,
            @NotBlank(message = "Dimension is required") @Size(max = 100) String dimension,
            @NotBlank(message = "Summary is required") @Size(max = 5000) String summary,
            @NotBlank(message = "Source title is required") @Size(max = 500) String sourceTitle,
            @NotBlank(message = "Source type is required") @Size(max = 100) String sourceType,
            @Size(max = 500) String sourcePublisher,
            @Size(max = 2000) String sourceUrl,
            @Size(max = 50) String status,
            @NotBlank(message = "Strength is required") @Size(max = 20) String strength,
            @Size(max = 64) String hypothesisId,
            @Size(max = 20) String relationship,
            @Size(max = 50) String evidenceKind
    ) {
        public AddEvidenceReq(String claimText, String dimension, String summary, String sourceTitle,
                              String sourceType, String sourcePublisher, String sourceUrl, String status,
                              String strength, String hypothesisId, String relationship) {
            this(claimText, dimension, summary, sourceTitle, sourceType, sourcePublisher, sourceUrl,
                    status, strength, hypothesisId, relationship, null);
        }
    }

    public record AttachEvidenceReq(
            @NotBlank(message = "Hypothesis ID is required") @Size(max = 64) String hypothesisId,
            @Size(max = 20) String relationship
    ) {}

    public record CreateExperimentReq(
            @Size(max = 64) String hypothesisId,
            @NotBlank(message = "Type is required") @Size(max = 100) String type,
            @NotBlank(message = "Hypothesis is required") @Size(max = 5000) String hypothesis,
            @NotBlank(message = "Method is required") @Size(max = 5000) String method,
            @NotBlank(message = "Audience is required") @Size(max = 2000) String audience,
            @NotBlank(message = "Expected outcome is required") @Size(max = 5000) String expectedOutcome,
            @Size(max = 500) String targetMetricLabel,
            @Size(max = 500) String targetMetricValue,
            @Size(max = 50) String status,
            @Size(max = 50) String thresholdOperator,
            @DecimalMin("0") BigDecimal thresholdValue,
            @DecimalMin("0") BigDecimal successThreshold,
            @DecimalMin("0") BigDecimal failureThreshold,
            @Min(1) Integer minimumSampleSize,
            @Size(max = 50) String metricUnit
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
            @Size(max = 5000) String hypothesis,
            @Size(max = 5000) String method,
            @Size(max = 2000) String audience,
            @Size(max = 5000) String expectedOutcome,
            @Size(max = 500) String targetMetricLabel,
            @Size(max = 500) String targetMetricValue,
            @DecimalMin("0") BigDecimal successThreshold,
            @DecimalMin("0") BigDecimal failureThreshold,
            @Min(1) Integer minimumSampleSize,
            @Size(max = 50) String metricUnit
    ) {
        public UpdateExperimentReq(String hypothesis, String method, String audience,
                                   String expectedOutcome, String targetMetricLabel, String targetMetricValue) {
            this(hypothesis, method, audience, expectedOutcome, targetMetricLabel, targetMetricValue,
                    null, null, null, null);
        }
    }

    public record RecordExperimentReq(
            @NotBlank(message = "Actual outcome is required") @Size(max = 5000) String actualOutcome,
            @Size(max = 50) String status,
            @Size(max = 5000) String interpretation,
            @Size(max = 5000) String generatedClaimText,
            @Size(max = 100) String dimension,
            @Size(max = 20) String evidenceStrength,
            BigDecimal actualValue,
            @Size(max = 50) String resultOutcome,
            @Size(max = 50) String decision,
            @Size(max = 5000) String rationale,
            @Size(max = 50) String evidenceKind,
            @Min(0) Integer observedSampleSize,
            @DecimalMin("0") BigDecimal observedValue,
            @Size(max = 5000) String decisionReason,
            @Size(max = 50) String resultEvidenceKind,
            @Size(max = 2000) String sourceUrl
    ) {
        public RecordExperimentReq(String actualOutcome, String status, String interpretation,
                                   String generatedClaimText, String dimension, String evidenceStrength) {
            this(actualOutcome, status, interpretation, generatedClaimText, dimension, evidenceStrength,
                    null, null, null, null, null, null, null, null, null, null);
        }
    }

    public record CreateBranchReq(
            @NotBlank(message = "Branch name is required") @Size(max = 500) String name,
            @Size(max = 64) String parentBranchId,
            @NotBlank(message = "Branch reason is required") @Size(max = 5000) String reason,
            @Size(max = 50) List<@Size(max = 1000) String> assumptionsChanged,
            @Size(max = 500) String changedTargetCustomer,
            @Size(max = 5000) String changedValueProposition,
            @Size(max = 2000) String unresolvedQuestion,
            @Size(max = 2000) String intendedExperiment,
            Boolean activateImmediately,
            @Size(max = 50) String pivotType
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
            @Size(max = 500) String name,
            @Size(max = 5000) String reason,
            @Size(max = 50) List<@Size(max = 1000) String> assumptionsChanged,
            @Size(max = 500) String changedTargetCustomer,
            @Size(max = 5000) String changedValueProposition,
            @Size(max = 2000) String unresolvedQuestion,
            @Size(max = 2000) String intendedExperiment
    ) {}

    public record PromoteBranchReq(
            @NotBlank(message = "Experiment ID is required") @Size(max = 64) String experimentId,
            @NotBlank(message = "Evidence ID is required") @Size(max = 64) String evidenceId
    ) {}

    public record CreateProspectReq(
            @NotBlank(message = "Name is required") @Size(max = 200) String name,
            @NotBlank(message = "Company is required") @Size(max = 500) String company,
            @NotBlank(message = "Role is required") @Size(max = 200) String role,
            @Size(max = 255) String email
    ) {}

    public record UpdateProspectReq(
            @Size(max = 50) String state,
            @Size(max = 50) String verificationState,
            @Size(max = 255) String recipientEmail
    ) {}

    public record BulkUpdateProspectsReq(
            @NotEmpty(message = "Prospect IDs are required") @Size(max = 500) List<@NotBlank @Size(max = 64) String> prospectIds,
            @NotBlank(message = "Action is required") @Size(max = 50) String action,
            @Size(max = 64) String campaignId
    ) {}

    public record SaveOutreachMessageReq(
            @Size(max = 64) String id,
            @NotBlank(message = "Prospect ID is required") @Size(max = 64) String prospectId,
            @Size(max = 64) String campaignId,
            @NotBlank(message = "Subject is required") @Size(max = 500) String subject,
            @NotBlank(message = "Body is required") @Size(max = 20000) String body,
            @NotBlank(message = "Review state is required") @Size(max = 50) String reviewState,
            @Size(max = 2000) String riskReason
    ) {}

    public record UpdateOutreachMessageStateReq(
            @NotBlank(message = "Review state is required") @Size(max = 50) String reviewState
    ) {}

    public record ReplyReq(
            @NotBlank(message = "Reply label is required") @Size(max = 100) String label,
            @Size(max = 5000) String quote,
            @Size(max = 64) String prospectId,
            @Min(0) @Max(100) Integer sentimentScore,
            @Size(max = 20) List<@Size(max = 100) String> objectionTags,
            @Size(max = 50) String provenance,
            Boolean simulated
    ) {
        public ReplyReq(String label, String quote, String prospectId) {
            this(label, quote, prospectId, null, null, null, null);
        }
    }

    public record RecordRepliesReq(
            @NotEmpty(message = "At least one reply is required") @Size(max = 200) List<@NotNull @Valid ReplyReq> replies
    ) {}

    public record LandingMetricsReq(
            @Min(value = 0, message = "Visitors must be 0 or greater") int visitors,
            @Min(value = 0, message = "Signups must be 0 or greater") int signups,
            @Size(max = 5000) String claimText,
            @Size(max = 50) String status,
            @Size(max = 100) String dimension,
            @Size(max = 4000) String notes
    ) {}

    public record RecordMetricReq(
            @NotBlank(message = "Metric label is required") @Size(max = 500) String label,
            @NotBlank(message = "Metric value is required") @Size(max = 500) String value,
            @Size(max = 50) String state
    ) {}

    public record UpdateCategoryReq(
            @NotBlank(message = "Category is required") @Size(max = 100) String category
    ) {}

    public record StartAutonomousReq(
            @NotBlank(message = "Goal is required") @Size(max = 100) String goal,
            @Min(value = 1, message = "maxIterations must be between 1 and 5") @Max(value = 5, message = "maxIterations must be between 1 and 5") int maxIterations,
            @Size(max = 4000) String constraints
    ) {}

    public record CreateMarketingIterationReq(
            @NotBlank(message = "Headline is required") @Size(max = 500) String headline,
            @NotBlank(message = "New hypothesis is required") @Size(max = 2000) String newHypothesis,
            @Size(max = 2000) String newPositioning,
            @Size(max = 2000) String previousMessage,
            @Size(max = 2000) String valueProposition,
            @Size(max = 500) String cta,
            @Size(max = 255) String channel,
            @Size(max = 2000) String expectedEffect,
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
            List<dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto> customDomains,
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
    ) {
        public BusinessProjectDto(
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
        ) {
            this(id, workspaceOwnerId, effectiveTier, name, originalIdea, targetCustomer, subjectType, analysisGoal,
                    website, description, geography, currentHypothesis, hypotheses, stage, decision, decisionProvenance,
                    recommendedDecision, recommendedProvenance, userDecision, userDecisionProvenance, confidence,
                    evidenceStrength, risks, health, validationRoute, claims, evidence, sources, experiments,
                    landingPages, null, icp, prospects, outreachMessages, campaigns, replyInsights, replySynthesis,
                    branches, autonomousRuns, marketingIterations, metrics, timeline, updatedAt, isArchived, archivedAt,
                    synthetic, analysisContext);
        }
    }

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
            String kind,
            String provenance,
            Integer sentimentScore,
            List<String> objectionTags
    ) {
        public EvidenceDto(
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
        ) {
            this(id, projectId, claimId, summary, sourceId, status, strength, dimension, capturedAt, evidenceKind, kind, null, null, null);
        }
    }

    public record SourceDto(
            String id,
            String projectId,
            String title,
            String type,
            String publisher,
            String url,
            String status,
            String note,
            String capturedAt,
            String kind,
            String provenance,
            Integer sentimentScore,
            List<String> objectionTags
    ) {
        public SourceDto(
                String id,
                String projectId,
                String title,
                String type,
                String publisher,
                String url,
                String status,
                String note,
                String capturedAt
        ) {
            this(id, projectId, title, type, publisher, url, status, note, capturedAt, null, null, null, null);
        }
    }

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
            @Size(max = 64) String id,
            @Size(max = 64) String projectId,
            @Size(max = 255) String slug,
            @Size(max = 64) String hypothesisId,
            @Size(max = 5000) String hypothesis,
            @Size(max = 2000) String audience,
            @Size(max = 500) String headline,
            @Size(max = 1000) String subheadline,
            @Size(max = 5000) String valueProposition,
            @Size(max = 20) List<@Size(max = 500) String> valuePropBullets,
            @Size(max = 500) String cta,
            @Size(max = 20) List<@Size(max = 500) String> trustElements,
            @Size(max = 1000) String trustDisclaimerText,
            @Size(max = 500) String pricingSignal,
            @Size(max = 1000) String successCriteria,
            @Size(max = 50) String state,
            @Min(0) int visitorCount,
            @Min(0) int ctaClickCount,
            @Min(0) int signupCount,
            @Size(max = 64) String publishedAt,
            dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto customDomain
    ) {
        public LandingPageDto(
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
        ) {
            this(id, projectId, slug, hypothesisId, hypothesis, audience, headline, subheadline, valueProposition,
                    valuePropBullets, cta, trustElements, trustDisclaimerText, pricingSignal, successCriteria, state,
                    visitorCount, ctaClickCount, signupCount, publishedAt, null);
        }
    }

    public record IcpProfileDto(
            @Size(max = 30) List<@Size(max = 200) String> industries,
            @Size(max = 255) String companySize,
            @Size(max = 255) String geography,
            @Size(max = 255) String revenueRange,
            @Size(max = 30) List<@Size(max = 200) String> technologySignals,
            @Size(max = 30) List<@Size(max = 200) String> triggerSignals,
            @Size(max = 2000) String likelyPain,
            @Size(max = 255) String buyerRole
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
            String verificationState,
            String channel
    ) {
        public ProspectDto(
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
        ) {
            this(id, projectId, company, website, industry, location, employeeCount, fitScore, reasonForFit,
                    probablePain, suggestedBuyer, recipientEmail, contacts, state, verificationState, null);
        }
    }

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
            String state,
            String target,
            String current
    ) {
        public MetricDto(String label, String value, String state) {
            this(label, value, state, null, null);
        }

        public MetricDto(String label, String target, String current, String state) {
            this(label, null, state, target, current);
        }
    }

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
