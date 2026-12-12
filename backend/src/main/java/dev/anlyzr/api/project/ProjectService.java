package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.api.publicval.PublicCtaEmail;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.SharedRateLimiter;
import dev.anlyzr.common.IdGenerator;
import dev.anlyzr.domain.branch.Branch;
import dev.anlyzr.domain.branch.BranchRepository;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmission;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.metric.BusinessMetric;
import dev.anlyzr.domain.metric.BusinessMetricRepository;
import dev.anlyzr.domain.marketing.MarketingIteration;
import dev.anlyzr.domain.marketing.MarketingIterationRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.reply.ReplyInsight;
import dev.anlyzr.domain.reply.ReplyInsightRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.domain.timeline.TimelineEvent;
import dev.anlyzr.domain.timeline.TimelineRepository;
import dev.anlyzr.research.MarketResearchEngine;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.Duration;
import java.util.*;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.core.retry.RetryPolicy;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.ContentBlock;
import software.amazon.awssdk.services.bedrockruntime.model.ConversationRole;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseRequest;
import software.amazon.awssdk.services.bedrockruntime.model.ConverseResponse;
import software.amazon.awssdk.services.bedrockruntime.model.InferenceConfiguration;
import software.amazon.awssdk.services.bedrockruntime.model.Message;
import software.amazon.awssdk.services.bedrockruntime.model.SystemContentBlock;

@Service
@Transactional
public class ProjectService {

    private static final Logger log = LoggerFactory.getLogger(ProjectService.class);

    @Value("${ANLYZR_REPLY_AI_API_KEY:${ANLYZR_BOARD_OPENAI_API_KEY:}}") private String replyAiKey;
    @Value("${anlyzr.reply.ai.model:${ANLYZR_REPLY_AI_MODEL:gpt-4o-mini}}") private String replyAiModel;
    @Value("${ANLYZR_REPLY_AI_URL:https://api.openai.com/v1/chat/completions}") private String replyAiUrl;
    @Value("${ANLYZR_RESEARCH_RATE_LIMIT_PER_WORKSPACE:5}") private int maxResearchPerWorkspace;
    @Value("${anlyzr.outreach.enabled:true}") private boolean outreachEnabled = true;
    @Value("${anlyzr.board.provider:local}") private String boardProvider = "local";
    @Value("${anlyzr.board.bedrock.model:eu.amazon.nova-lite-v1:0}") private String icpBedrockModel = "eu.amazon.nova-lite-v1:0";
    @Value("${anlyzr.board.bedrock.region:eu-central-1}") private String icpBedrockRegion = "eu-central-1";
    private final ObjectMapper replyJson = new ObjectMapper();

    private static final Set<String> SUBJECT_TYPES = Set.of("IDEA", "EXISTING_BUSINESS");
    private static final Set<String> ANALYSIS_GOALS = Set.of(
            "FIND_GROWTH_OPPORTUNITIES", "ENTER_NEW_MARKET", "LAUNCH_NEW_PRODUCT",
            "VALIDATE_DEMAND", "ANALYZE_POSITIONING", "ANALYZE_COMPETITION", "OTHER");

    private final ProjectRepository projectRepository;
    private final CustomDomainRepository customDomainRepository;
    private final HypothesisRepository hypothesisRepository;
    private final SourceRepository sourceRepository;
    private final ClaimRepository claimRepository;
    private final EvidenceRepository evidenceRepository;
    private final HypothesisEvidenceLinkRepository linkRepository;
    private final ExperimentRepository experimentRepository;
    private final BranchRepository branchRepository;
    private final LandingPageRepository landingPageRepository;
    private final PublicCtaSubmissionRepository ctaSubmissionRepository;
    private final ProspectRepository prospectRepository;
    private final CampaignRepository campaignRepository;
    private final OutreachMessageRepository outreachMessageRepository;
    private final BusinessMetricRepository metricRepository;
    private final TimelineRepository timelineRepository;
    private final ReplyInsightRepository replyInsightRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final dev.anlyzr.api.subscription.SubscriptionService subscriptionService;
    private final MarketResearchEngine marketResearchEngine;
    private final AutonomousValidationService autonomousValidationService;
    private final MarketingIterationRepository marketingIterationRepository;
    private final TeamAccessService teamAccess;
    private final OperationalAuditService audit;
    private final SharedRateLimiter researchLimiter;
    private final org.springframework.transaction.support.TransactionTemplate transactions;
    @Autowired
    private dev.anlyzr.api.outreach.OutreachQueueIntegrityService outreachQueueIntegrity;
    @Autowired(required = false)
    private dev.anlyzr.controlplane.AiCallBudgetService aiCallBudgetService;

    @Autowired(required = false)
    private BedrockRuntimeClient bedrockClient;
    private boolean ownsBedrockClient = false;
    @Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;

    public void setAiCallBudgetService(dev.anlyzr.controlplane.AiCallBudgetService aiCallBudgetService) {
        this.aiCallBudgetService = aiCallBudgetService;
    }

    public void setBedrockClient(BedrockRuntimeClient bedrockClient) {
        this.bedrockClient = bedrockClient;
        this.ownsBedrockClient = false;
    }

    private <T> T inTransaction(java.util.function.Supplier<T> action) {
        return transactions != null ? transactions.execute(status -> action.get()) : action.get();
    }

    private void inTransactionWithoutResult(Runnable action) {
        if (transactions != null) {
            transactions.executeWithoutResult(status -> action.run());
        } else {
            action.run();
        }
    }

    @Autowired(required = false)
    private ReplySynthesisService replySynthesisService;
    @Autowired(required = false)
    private ProjectOutreachService projectOutreachService;

    public void setReplySynthesisService(ReplySynthesisService replySynthesisService) {
        this.replySynthesisService = replySynthesisService;
    }

    public void setProjectOutreachService(ProjectOutreachService projectOutreachService) {
        this.projectOutreachService = projectOutreachService;
    }

    private ReplySynthesisService getReplySynthesisService() {
        if (this.replySynthesisService != null) {
            return this.replySynthesisService;
        }
        return new ReplySynthesisService(
                projectRepository, sourceRepository, subscriptionService,
                aiCallBudgetService, transactions, audit, teamAccess
        );
    }

    private ProjectOutreachService getProjectOutreachService() {
        if (this.projectOutreachService != null) {
            return this.projectOutreachService;
        }
        return new ProjectOutreachService(
                projectRepository, prospectRepository, campaignRepository,
                outreachMessageRepository, sourceRepository, claimRepository,
                evidenceRepository, replyInsightRepository, subscriptionRepository,
                subscriptionService, timelineRepository, hypothesisRepository,
                experimentRepository, teamAccess, audit, outreachQueueIntegrity
        );
    }

    @Autowired
    public ProjectService(
            ProjectRepository projectRepository,
            HypothesisRepository hypothesisRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            HypothesisEvidenceLinkRepository linkRepository,
            ExperimentRepository experimentRepository,
            BranchRepository branchRepository,
            LandingPageRepository landingPageRepository,
            PublicCtaSubmissionRepository ctaSubmissionRepository,
            ProspectRepository prospectRepository,
            CampaignRepository campaignRepository,
            OutreachMessageRepository outreachMessageRepository,
            BusinessMetricRepository metricRepository,
            TimelineRepository timelineRepository,
            ReplyInsightRepository replyInsightRepository,
            SubscriptionRepository subscriptionRepository,
            MarketResearchEngine marketResearchEngine,
            AutonomousValidationService autonomousValidationService,
            MarketingIterationRepository marketingIterationRepository,
            TeamAccessService teamAccess,
            CustomDomainRepository customDomainRepository,
            OperationalAuditService audit,
            SharedRateLimiter researchLimiter,
            org.springframework.transaction.support.TransactionTemplate transactions,
            dev.anlyzr.api.subscription.SubscriptionService subscriptionService
    ) {
        this.projectRepository = projectRepository;
        this.customDomainRepository = customDomainRepository;
        this.hypothesisRepository = hypothesisRepository;
        this.sourceRepository = sourceRepository;
        this.claimRepository = claimRepository;
        this.evidenceRepository = evidenceRepository;
        this.linkRepository = linkRepository;
        this.experimentRepository = experimentRepository;
        this.branchRepository = branchRepository;
        this.landingPageRepository = landingPageRepository;
        this.ctaSubmissionRepository = ctaSubmissionRepository;
        this.prospectRepository = prospectRepository;
        this.campaignRepository = campaignRepository;
        this.outreachMessageRepository = outreachMessageRepository;
        this.metricRepository = metricRepository;
        this.timelineRepository = timelineRepository;
        this.replyInsightRepository = replyInsightRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.subscriptionService = subscriptionService;
        this.marketResearchEngine = marketResearchEngine;
        this.autonomousValidationService = autonomousValidationService;
        this.marketingIterationRepository = marketingIterationRepository;
        this.teamAccess = teamAccess;
        this.audit = audit;
        this.researchLimiter = researchLimiter;
        this.transactions = transactions;
    }

    // ==========================================
    // PROJECTS & LIFECYCLE
    // ==========================================

    @Transactional(readOnly = true)
    public List<BusinessProjectDto> listProjects(String userId, boolean includeArchived) {
        return listProjects(userId, includeArchived, null, null);
    }

    @Transactional(readOnly = true)
    public List<BusinessProjectDto> listProjects(String userId, boolean includeArchived, Integer page, Integer size) {
        int pageIndex = page == null || page < 0 ? 0 : page;
        int pageSize = size == null || size <= 0 ? 50 : Math.min(size, 100);
        org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(pageIndex, pageSize);

        Set<String> ownerIds = new LinkedHashSet<>();
        ownerIds.add(userId);
        if (teamAccess != null) {
            ownerIds.addAll(teamAccess.activeOwnerIds(userId));
        }

        List<Project> projects = includeArchived
                ? projectRepository.findByUserIdInOrderByCreatedAtDesc(ownerIds, pageable)
                : projectRepository.findByUserIdInAndIsArchivedFalseOrderByCreatedAtDesc(ownerIds, pageable);

        if ((projects == null || projects.isEmpty()) && pageIndex == 0) {
            List<Project> fallback = new ArrayList<>(includeArchived
                    ? safeList(projectRepository.findByUserIdOrderByCreatedAtDesc(userId))
                    : safeList(projectRepository.findByUserIdAndIsArchivedFalseOrderByCreatedAtDesc(userId)));
            if (teamAccess != null) {
                for (String ownerId : teamAccess.activeOwnerIds(userId)) {
                    fallback.addAll(includeArchived
                            ? safeList(projectRepository.findByUserIdOrderByCreatedAtDesc(ownerId))
                            : safeList(projectRepository.findByUserIdAndIsArchivedFalseOrderByCreatedAtDesc(ownerId)));
                }
            }
            fallback.sort(Comparator.comparing(Project::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())));
            projects = fallback.stream().limit(pageSize).toList();
        }

        return toDtosBatch(safeList(projects));
    }

    @Transactional(readOnly = true)
    public BusinessProjectDto getProject(String userId, String projectId) {
        Project project = getProjectOrThrow(userId, projectId);
        return toDto(project);
    }

    @Transactional(propagation = Propagation.SUPPORTS)
    public BusinessProjectDto createProject(String userId, ProjectDraftReq draft) {
        String ownerId = draft.workspaceOwnerId() == null ? userId : draft.workspaceOwnerId();
        if (!ownerId.equals(userId) && (teamAccess == null || !teamAccess.canAccessOwner(userId, ownerId))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
        }
        if (teamAccess != null) teamAccess.requirePermission(userId, ownerId, TeamPermission.PROJECT_WRITE);
        if (draft.idea() == null || draft.idea().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idea or business name is required");
        }
        String subjectType = normalizeSubjectType(draft.subjectType());
        String website = normalizeWebsite(draft.website());
        String description = optionalText(draft.description());
        if ("EXISTING_BUSINESS".equals(subjectType) && description == null && website == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A business description or website is required");
        }
        String analysisGoal = normalizeAnalysisGoal(firstPresent(draft.analysisGoal(), draft.primaryGoal()), subjectType);
        inTransactionWithoutResult(() -> subscriptionService.consumeCredits(ownerId, 1));

        Project project = new Project();
        project.setUserId(ownerId);
        String businessName = optionalText(draft.businessName());
        project.setName("EXISTING_BUSINESS".equals(subjectType) && businessName != null ? businessName : deriveName(draft.idea()));
        project.setOriginalIdea(description != null ? description : draft.idea().trim());
        project.setTargetCustomer(optionalText(draft.targetCustomer()));
        project.setSubjectType(subjectType);
        project.setAnalysisGoal(analysisGoal);
        project.setWebsite(website);
        project.setSubjectDescription(description != null ? description : draft.idea().trim());
        project.setGeography(optionalText(draft.geography()));
        project.setBusinessCategory(draft.categoryHint() != null ? draft.categoryHint() : "b2b_saas");
        project.setStage("idea");
        project.setDecision("research_more");
        project.setRecommendedDecision("research_more");
        project.setHealth("unknown");
        project.setConfidence(35);
        project.setSynthetic(false);
        autoPopulateIcp(project, true);

        return inTransaction(() -> {
            projectRepository.save(project);

            if (website != null) {
                Source websiteSource = new Source();
                websiteSource.setProjectId(project.getId());
                websiteSource.setTitle(project.getName() + " website");
                websiteSource.setType("website");
                websiteSource.setPublisher(project.getName());
                websiteSource.setUrl(website);
                websiteSource.setStatus("user_supplied");
                websiteSource.setNote("Website supplied by the user; its contents have not been independently confirmed.");
                sourceRepository.save(websiteSource);
            }

            Hypothesis mainHyp = new Hypothesis();
            mainHyp.setProjectId(project.getId());
            mainHyp.setCategory("demand");
            mainHyp.setStatement(initialHypothesis(project));
            mainHyp.setTargetCustomer(project.getTargetCustomer());
            mainHyp.setStatus("untested");
            mainHyp.setConfidence(40);
            mainHyp.setUnresolvedQuestion(initialQuestion(project));
            mainHyp.setCurrent(true);
            mainHyp.setRiskiest(true);
            mainHyp.setRiskRationale("Demand from the named target customer is the earliest assumption that can invalidate this idea.");
            hypothesisRepository.save(mainHyp);

            if ("IDEA".equals(subjectType)) {
                createRecommendedValidationExperiment(project, mainHyp);
            }

            addTimelineEvent(project.getId(), "Project created", "Initial " + subjectType.toLowerCase().replace('_', ' ') + " context registered for " + analysisGoal.toLowerCase().replace('_', ' ') + ".", "project");
            evaluateAndApplyVerdict(project);

            BusinessProjectDto result = toDto(projectRepository.save(project));
            recordAudit(userId, project.getId(), "PROJECT_CREATED");
            if (metrics != null) metrics.recordProjectCreated();
            return result;
        });
    }

    @Transactional
    public BusinessProjectDto updateProject(String userId, String projectId, UpdateProjectReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        AnalysisContextDto context = req.analysisContext();
        if (req.name() != null && !req.name().isBlank()) project.setName(req.name().trim());
        if (req.originalIdea() != null && !req.originalIdea().isBlank() && !req.originalIdea().trim().equals(project.getOriginalIdea())) {
            project.setOriginalIdea(req.originalIdea().trim());
            project.setReplySynthesis(null);
        }
        if (!isGenericOrBlankAudience(req.targetCustomer(), project.getGeography()) && !req.targetCustomer().trim().equals(project.getTargetCustomer())) {
            project.setTargetCustomer(req.targetCustomer().trim());
            project.setReplySynthesis(null);
        }
        if (req.stage() != null && !req.stage().isBlank()) project.setStage(req.stage());
        String subjectType = firstPresent(req.subjectType(), context != null ? context.subjectType() : null);
        String analysisGoal = firstPresent(req.analysisGoal(), context != null ? context.primaryGoal() : null);
        String website = firstPresent(req.website(), context != null ? context.website() : null);
        String description = firstPresent(req.description(), context != null ? context.subjectDescription() : null);
        String geography = firstPresent(req.geography(), context != null ? context.geography() : null);
        if (subjectType != null) project.setSubjectType(normalizeSubjectType(subjectType));
        if (analysisGoal != null) project.setAnalysisGoal(normalizeAnalysisGoal(analysisGoal, project.getSubjectType()));
        if (website != null) project.setWebsite(normalizeWebsite(website));
        if (description != null) project.setSubjectDescription(optionalText(description));
        if (geography != null) project.setGeography(optionalText(geography));
        if ("EXISTING_BUSINESS".equals(project.getSubjectType()) && project.getSubjectDescription() == null && project.getWebsite() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A business description or website is required");
        }

        addTimelineEvent(projectId, "Project details updated", "Updated project metadata.", "project");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "PROJECT_UPDATED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto archiveProject(String userId, String projectId) {
        Project project = getOwnedProjectOrThrow(userId, projectId);
        project.setArchived(true);
        project.setArchivedAt(Instant.now());
        project.setStage("archived");
        addTimelineEvent(projectId, "Project archived", "Project archived and removed from active decision loop.", "project");
        recordAudit(userId, projectId, "PROJECT_ARCHIVED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto restoreProject(String userId, String projectId) {
        Project project = getOwnedProjectOrThrow(userId, projectId);
        project.setArchived(false);
        project.setArchivedAt(null);
        project.setStage("idea");
        addTimelineEvent(projectId, "Project restored", "Project restored to active workspace.", "project");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "PROJECT_RESTORED");
        return toDto(projectRepository.save(project));
    }

    public void deleteProject(String userId, String projectId) {
        Project project = getOwnedProjectOrThrow(userId, projectId);
        boolean activeDomain = customDomainRepository.findByProjectIdOrderByCreatedAtDesc(projectId).stream()
                .anyMatch(domain -> "provisioning".equalsIgnoreCase(domain.getVerificationStatus())
                        || "verified".equalsIgnoreCase(domain.getVerificationStatus())
                        || domain.getActivationCertificateArn() != null
                        || domain.getActivationListenerRuleArn() != null
                        || domain.getActivationHttpsVerifiedAt() != null);
        if (activeDomain) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Deactivate the HTTPS certificate and listener route before deleting this project");
        }
        projectRepository.delete(project);
        recordAudit(userId, projectId, "PROJECT_DELETED");
    }

    // ==========================================
    // HYPOTHESES
    // ==========================================

    public BusinessProjectDto createHypothesis(String userId, String projectId, CreateHypothesisReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Hypothesis h = new Hypothesis();
        h.setProjectId(projectId);
        h.setCategory(req.category() != null ? req.category() : "demand");
        h.setStatement(req.statement());
        h.setTargetCustomer(!isGenericOrBlankAudience(req.targetCustomer(), project.getGeography())
                ? req.targetCustomer().trim() : resolveAudience(project));
        h.setUnresolvedQuestion(req.unresolvedQuestion() != null ? req.unresolvedQuestion() : "");
        h.setStatus(req.initialStatus() != null ? req.initialStatus() : "untested");
        h.setConfidence(30);
        h.setRiskRationale(req.riskRationale());
        if (Boolean.TRUE.equals(req.riskiest())) {
            hypothesisRepository.clearRiskiestForProject(projectId);
            h.setRiskiest(true);
        }
        hypothesisRepository.save(h);

        addTimelineEvent(projectId, "Hypothesis added", "Created hypothesis in category: " + h.getCategory(), "research");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "HYPOTHESIS_CREATED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateHypothesis(String userId, String projectId, String hypId, UpdateHypothesisReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        if (req.category() != null) h.setCategory(req.category());
        if (req.statement() != null) h.setStatement(req.statement());
        if (req.targetCustomer() != null && !isGenericOrBlankAudience(req.targetCustomer(), project.getGeography())) {
            h.setTargetCustomer(req.targetCustomer().trim());
        }
        if (req.unresolvedQuestion() != null) h.setUnresolvedQuestion(req.unresolvedQuestion());
        if (req.status() != null) h.setStatus(req.status());
        hypothesisRepository.save(h);

        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "HYPOTHESIS_UPDATED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto setCurrentHypothesis(String userId, String projectId, String hypId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        hypothesisRepository.clearCurrentForProject(projectId);
        h.setCurrent(true);
        hypothesisRepository.clearRiskiestForProject(projectId);
        h.setRiskiest(true);
        hypothesisRepository.save(h);

        addTimelineEvent(projectId, "Active hypothesis changed", "Primary hypothesis set to: " + h.getStatement(), "research");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "CURRENT_HYPOTHESIS_CHANGED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateHypothesisStatus(String userId, String projectId, String hypId, String status) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        h.setStatus(status);
        hypothesisRepository.save(h);

        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "HYPOTHESIS_STATUS_CHANGED");
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // DECISION & PROVENANCE
    // ==========================================

    public BusinessProjectDto recordDecision(String userId, String projectId, RecordDecisionReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req.decision() == null || !Set.of("research_more", "test_demand", "build", "pivot", "pause", "stop").contains(req.decision()) ||
                req.reason() == null || req.reason().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid decision and reason are required.");
        }
        evaluateAndApplyVerdict(project);
        if ("build".equals(req.decision()) && !"build".equals(project.getRecommendedDecision())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Build requires a successful linked test with observed or committed buyer action and a source link.");
        }
        if (Set.of("pivot", "pause", "stop").contains(req.decision())) {
            requireRecordedExperimentEvidence(projectId);
        }
        project.setUserDecision(req.decision());
        project.setUserVerdictReason(req.reason());
        project.setUserStrongestSupport(req.strongestSupport() != null ? req.strongestSupport() : "");
        project.setUserStrongestContradiction(req.strongestContradiction() != null ? req.strongestContradiction() : "");
        project.setUserBiggestUnknown(req.biggestUnknown() != null ? req.biggestUnknown() : "");
        project.setUserNextRecommendedAction(req.nextRecommendedAction() != null ? req.nextRecommendedAction() : "");

        project.setDecision(req.decision());

        addTimelineEvent(projectId, "Founder decision recorded", "Explicit decision recorded: " + req.decision() + " (" + req.reason() + ")", "decision");
        evaluateAndApplyVerdict(project);
        BusinessProjectDto result = toDto(projectRepository.save(project));
        recordAudit(userId, projectId, "PROJECT_DECISION_RECORDED");
        return result;
    }

    // ==========================================
    // RESEARCH & EVIDENCE
    // ==========================================

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BusinessProjectDto runResearch(String userId, String projectId) {
        return runResearch(userId, projectId, null);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BusinessProjectDto runResearch(String userId, String projectId, ResearchRequestDto request) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.RESEARCH_RUN);
        if (researchLimiter != null) {
            SharedRateLimiter.Decision decision = researchLimiter.consume(
                    "research-workspace:" + project.getUserId(), maxResearchPerWorkspace);
            if (!decision.allowed()) {
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Research limit reached. Retry in " + decision.retryAfterSeconds() + " seconds.");
            }
        }
        if (transactions != null) {
            transactions.executeWithoutResult(status -> subscriptionService.consumeCredits(project.getUserId(), 1));
        } else {
            subscriptionService.consumeCredits(project.getUserId(), 1);
        }

        MarketResearchEngine.ExecutionResult result;
        if (marketResearchEngine != null) {
            result = marketResearchEngine.executeResearch(project, request);
        } else {
            result = new MarketResearchEngine.ExecutionResult("simulated", true, 1, 1, 1,
                    "Market intelligence and competitor signals generated with synthetic provenance.", List.of());
        }

        java.util.function.Supplier<BusinessProjectDto> persistResearchOutcome = () -> {
            if ("idea".equals(project.getStage())) {
                project.setStage("research");
            }

            if (result.isSynthetic()) {
                addTimelineEvent(projectId, "Synthetic research synthesized",
                        result.summaryMessage(), "research");
            } else {
                addTimelineEvent(projectId, "Live market research ingested",
                        result.summaryMessage(), "research");
            }

            evaluateAndApplyVerdict(project);
            BusinessProjectDto response = toDto(projectRepository.save(project));
            recordAudit(userId, projectId, result.isSynthetic() ? "RESEARCH_SYNTHETIC_COMPLETED" : "RESEARCH_LIVE_COMPLETED");
            if (metrics != null) metrics.recordResearchCompleted();
            return response;
        };

        return transactions != null ? transactions.execute(status -> persistResearchOutcome.get()) : persistResearchOutcome.get();
    }

    public BusinessProjectDto addEvidence(String userId, String projectId, AddEvidenceReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req.hypothesisId() != null && !req.hypothesisId().isBlank()) {
            hypothesisRepository.findByIdAndProjectId(req.hypothesisId(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found in project"));
        }
        String manualKind = normalizeEvidenceKind(req.evidenceKind());
        if ("external_research".equals(manualKind) && (req.sourceUrl() == null || req.sourceUrl().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "External research requires a source URL");
        }
        String normalizedUrl = (req.sourceUrl() != null && !req.sourceUrl().isBlank())
                ? normalizeWebsite(req.sourceUrl())
                : null;

        Source s = new Source();
        s.setProjectId(projectId);
        s.setTitle(req.sourceTitle());
        s.setType(req.sourceType());
        s.setPublisher(req.sourcePublisher());
        s.setUrl(normalizedUrl);
        s.setStatus("user_supplied");
        s.setNote("User supplied evidence source.");
        sourceRepository.save(s);

        Claim c = new Claim();
        c.setProjectId(projectId);
        c.setText(req.claimText());
        c.setAssumptionType(req.dimension());
        c.setConfidence(70);
        c.setStatus("user_supplied");
        claimRepository.save(c);

        Evidence e = new Evidence();
        e.setProjectId(projectId);
        e.setClaimId(c.getId());
        e.setSourceId(s.getId());
        e.setSummary(req.summary());
        // A manually logged note is useful provenance, but is not independently verified.
        e.setStatus(normalizeManualEvidenceStatus(req.status()));
        e.setStrength(req.strength() != null && !req.strength().isBlank() ? req.strength().trim() : "medium");
        e.setDimension(req.dimension());
        e.setEvidenceKind(manualKind);
        evidenceRepository.save(e);

        if (req.hypothesisId() != null && !req.hypothesisId().isBlank()) {
            HypothesisEvidenceLink link = new HypothesisEvidenceLink();
            link.setHypothesisId(req.hypothesisId());
            link.setEvidenceId(e.getId());
            link.setRelationship(req.relationship() != null ? req.relationship() : "supports");
            linkRepository.save(link);
        }

        addTimelineEvent(projectId, "Evidence recorded", "Recorded claim: " + req.claimText(), "evidence");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "EVIDENCE_ADDED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto attachEvidenceToHypothesis(String userId, String projectId, String hypId, String evId, String relationship) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found in project"));
        evidenceRepository.findByIdAndProjectId(evId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Evidence not found in project"));
        if (relationship != null && !Set.of("supports", "contradicts").contains(relationship)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "relationship must support or contradict");
        }
        if (!linkRepository.existsByHypothesisIdAndEvidenceId(hypId, evId)) {
            HypothesisEvidenceLink link = new HypothesisEvidenceLink();
            link.setHypothesisId(hypId);
            link.setEvidenceId(evId);
            link.setRelationship(relationship != null ? relationship : "supports");
            linkRepository.save(link);
            recordAudit(userId, projectId, "HYPOTHESIS_EVIDENCE_LINKED");
        }
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // EXPERIMENTS
    // ==========================================

    public BusinessProjectDto createExperiment(String userId, String projectId, CreateExperimentReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req.hypothesisId() != null && !req.hypothesisId().isBlank()) {
            hypothesisRepository.findByIdAndProjectId(req.hypothesisId(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found in project"));
        }
        Experiment exp = new Experiment();
        exp.setProjectId(projectId);
        exp.setHypothesisId(req.hypothesisId());
        exp.setType(req.type());
        exp.setStatus(req.status() != null ? req.status() : "draft");
        exp.setHypothesis(req.hypothesis());
        exp.setMethod(req.method());
        exp.setAudience(req.audience());
        exp.setExpectedOutcome(req.expectedOutcome());
        exp.setTargetMetricLabel(req.targetMetricLabel());
        exp.setTargetMetricValue(req.targetMetricValue());
        exp.setThresholdOperator(req.thresholdOperator());
        exp.setThresholdValue(req.thresholdValue());
        setDecisionRule(exp, req.successThreshold(), req.failureThreshold(), req.minimumSampleSize(), req.metricUnit());
        if ("running".equals(exp.getStatus()) && exp.getSuccessThreshold() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Set success and failure thresholds before starting the experiment");
        }
        experimentRepository.save(exp);

        addTimelineEvent(projectId, "Experiment created", "Created experiment: " + exp.getType(), "experiment");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "EXPERIMENT_CREATED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateExperiment(String userId, String projectId, String expId, UpdateExperimentReq updates) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        if (!"draft".equals(exp.getStatus()) && !"recommended".equals(exp.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Experiment rules cannot change after the test starts.");
        }

        if (updates.hypothesis() != null) exp.setHypothesis(updates.hypothesis());
        if (updates.method() != null) exp.setMethod(updates.method());
        if (updates.audience() != null) exp.setAudience(updates.audience());
        if (updates.expectedOutcome() != null) exp.setExpectedOutcome(updates.expectedOutcome());
        if (updates.targetMetricLabel() != null) exp.setTargetMetricLabel(updates.targetMetricLabel());
        if (updates.targetMetricValue() != null) exp.setTargetMetricValue(updates.targetMetricValue());
        if (updates.successThreshold() != null || updates.failureThreshold() != null || updates.minimumSampleSize() != null) {
            setDecisionRule(exp, updates.successThreshold() != null ? updates.successThreshold() : exp.getSuccessThreshold(),
                    updates.failureThreshold() != null ? updates.failureThreshold() : exp.getFailureThreshold(),
                    updates.minimumSampleSize() != null ? updates.minimumSampleSize() : exp.getMinimumSampleSize(),
                    updates.metricUnit() != null ? updates.metricUnit() : exp.getMetricUnit());
        }

        experimentRepository.save(exp);
        recordAudit(userId, projectId, "EXPERIMENT_UPDATED");
        return toDto(project);
    }

    public BusinessProjectDto updateExperimentStatus(String userId, String projectId, String expId, String newStatus) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        String currentStatus = exp.getStatus();
        if (!isValidExperimentTransition(currentStatus, newStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Illegal experiment status transition from " + currentStatus + " to " + newStatus);
        }
        if ("running".equals(newStatus) && exp.getSuccessThreshold() == null && exp.getThresholdValue() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Set experiment thresholds before starting");
        }
        if ("complete".equals(newStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Record the completed result with its source and evidence");
        }

        exp.setStatus(newStatus);
        if ("running".equals(newStatus) && exp.getStartDate() == null) {
            exp.setStartDate(Instant.now());
        }
        experimentRepository.save(exp);

        addTimelineEvent(projectId, "Experiment status changed", "Experiment " + expId + " moved to " + newStatus, "experiment");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "EXPERIMENT_STATUS_CHANGED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto duplicateExperiment(String userId, String projectId, String expId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Experiment source = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        Experiment copy = new Experiment();
        copy.setProjectId(projectId);
        copy.setHypothesisId(source.getHypothesisId());
        copy.setType(source.getType());
        copy.setStatus("draft");
        copy.setHypothesis(source.getHypothesis() + " (Copy)");
        copy.setMethod(source.getMethod());
        copy.setAudience(source.getAudience());
        copy.setExpectedOutcome(source.getExpectedOutcome());
        copy.setTargetMetricLabel(source.getTargetMetricLabel());
        copy.setTargetMetricValue(source.getTargetMetricValue());
        copy.setSuccessThreshold(source.getSuccessThreshold());
        copy.setFailureThreshold(source.getFailureThreshold());
        copy.setMinimumSampleSize(source.getMinimumSampleSize());
        copy.setMetricUnit(source.getMetricUnit());
        experimentRepository.save(copy);

        addTimelineEvent(projectId, "Experiment duplicated", "Duplicated experiment " + source.getType(), "experiment");
        recordAudit(userId, projectId, "EXPERIMENT_DUPLICATED");
        return toDto(project);
    }

    public BusinessProjectDto recordExperimentResult(String userId, String projectId, String expId, RecordExperimentReq payload) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        if ("complete".equals(exp.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Completed experiment provenance is immutable.");
        }

        exp.setActualOutcome(payload.actualOutcome());
        exp.setInterpretation(payload.interpretation());
        String resultStatus = payload.status() != null ? payload.status() : "complete";
        if (!Set.of("complete", "needs_review").contains(resultStatus) || !isValidExperimentTransition(exp.getStatus(), resultStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid experiment result status");
        }
        exp.setStatus(resultStatus);
        exp.setActualValue(payload.observedValue() != null ? payload.observedValue() : payload.actualValue());
        exp.setObservedSampleSize(payload.observedSampleSize());
        exp.setResultOutcome(resolveResultOutcome(exp, payload));
        exp.setEvidenceKind(normalizeEvidenceKind(payload.resultEvidenceKind() != null ? payload.resultEvidenceKind() : payload.evidenceKind()));
        exp.setDecision(decisionFor(exp, payload));
        exp.setRationale(reasonFor(exp, payload));
        if ("complete".equals(exp.getStatus())) exp.setCompletedAt(Instant.now());

        if (payload.sourceUrl() != null && !payload.sourceUrl().isBlank()) {
            try {
                URI sourceUri = URI.create(payload.sourceUrl());
                if (!Set.of("http", "https").contains(sourceUri.getScheme()) || sourceUri.getHost() == null) throw new IllegalArgumentException();
            } catch (IllegalArgumentException error) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Result source must be an HTTP(S) link");
            }
        }
        if ("complete".equals(exp.getStatus())) {
            Source s = new Source();
            s.setProjectId(projectId);
            s.setTitle("Experiment Result: " + exp.getType());
            s.setType("analytics_event");
            s.setStatus("user_supplied");
            s.setUrl(payload.sourceUrl());
            s.setNote("Founder-recorded experiment result; inspect the linked source and method before treating it as verified.");
            sourceRepository.save(s);

            Claim c = new Claim();
            c.setProjectId(projectId);
            c.setText(payload.generatedClaimText() != null && !payload.generatedClaimText().isBlank()
                    ? payload.generatedClaimText() : "Experiment result for " + exp.getHypothesis());
            c.setAssumptionType(payload.dimension() != null ? payload.dimension() : "demand");
            c.setConfidence(85);
            c.setStatus(evidenceStatusFor(exp));
            claimRepository.save(c);

            Evidence e = new Evidence();
            e.setProjectId(projectId);
            e.setClaimId(c.getId());
            e.setSourceId(s.getId());
            e.setSummary("Experiment outcome: " + payload.actualOutcome());
            e.setStatus(evidenceStatusFor(exp));
            e.setStrength(payload.evidenceStrength() != null ? payload.evidenceStrength() : "strong");
            e.setDimension(payload.dimension() != null ? payload.dimension() : "demand");
            e.setEvidenceKind(exp.getEvidenceKind());
            evidenceRepository.save(e);

            exp.getEvidenceGenerated().add(e.getId());
            linkExperimentEvidence(exp, e.getId());
        }

        experimentRepository.save(exp);
        addTimelineEvent(projectId, "Experiment result recorded", "Recorded result for " + exp.getType() + ": " + payload.actualOutcome(), "experiment");
        evaluateAndApplyVerdict(project);
        maybeGeneratePivotBranches(project, "experiment_outcome", exp);
        recordAudit(userId, projectId, "EXPERIMENT_RESULT_RECORDED");
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // BRANCHES
    // ==========================================

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BusinessProjectDto createBranch(String userId, String projectId, CreateBranchReq req) {
        Project initialProject = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req.parentBranchId() != null && !req.parentBranchId().isBlank()) {
            branchRepository.findByIdAndProjectId(req.parentBranchId(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parent branch not found in project"));
        }
        boolean activateImmediately = Boolean.TRUE.equals(req.activateImmediately());
        IcpProfileDto preExtractedIcp = activateImmediately
                ? extractIcpWithBedrock(buildBranchProbeProject(initialProject, req.changedTargetCustomer(), req.changedValueProposition()))
                : null;

        return inTransaction(() -> {
            Project project = initialProject;
            if (activateImmediately) {
                project = projectRepository.findByIdForUpdate(projectId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
                List<Branch> existing = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
                ensureBaselineBranch(project, existing);
            }
            Branch b = new Branch();
            b.setId(IdGenerator.newId());
            b.setCreatedAt(Instant.now());
            b.setProjectId(projectId);
            b.setParentBranchId(req.parentBranchId());
            b.setName(req.name());
            b.setReason(req.reason());
            b.setAssumptionsChanged(req.assumptionsChanged() != null ? req.assumptionsChanged() : List.of());
            b.setChangedTargetCustomer(req.changedTargetCustomer());
            b.setChangedValueProp(req.changedValueProposition());
            b.setUnresolvedQuestion(req.unresolvedQuestion());
            b.setIntendedExperiment(req.intendedExperiment());
            b.setPivotType(req.pivotType() != null && !req.pivotType().isBlank() ? req.pivotType() : "custom");
            boolean isUnspecifiedDraft = b.getAssumptionsChanged().isEmpty()
                    && (b.getChangedTargetCustomer() == null || b.getChangedTargetCustomer().isBlank())
                    && (b.getChangedValueProp() == null || b.getChangedValueProp().isBlank());
            b.setStatus(isUnspecifiedDraft && !activateImmediately ? "paused" : "active");
            b.setConfidence(isUnspecifiedDraft ? 0 : 40);
            branchRepository.save(b);

            addTimelineEvent(projectId, "Strategic branch created", "Created branch: " + b.getName(), "branch");
            recordAudit(userId, projectId, "BRANCH_CREATED");
            if (activateImmediately) {
                return activateBranchInternal(userId, project, b, preExtractedIcp);
            }
            return toDto(project);
        });
    }

    public BusinessProjectDto updateBranch(String userId, String projectId, String bId, UpdateBranchReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        if ("promoted".equals(b.getStatus()) || "baseline".equals(b.getStatus())
                || b.getSupportingExperimentId() != null || b.getSupportingEvidenceId() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A promoted branch is historical and cannot be edited; create a new branch.");
        }
        if (req.name() != null) b.setName(req.name());
        if (req.reason() != null) b.setReason(req.reason());
        if (req.assumptionsChanged() != null) b.setAssumptionsChanged(req.assumptionsChanged());
        if (req.changedTargetCustomer() != null) b.setChangedTargetCustomer(req.changedTargetCustomer());
        if (req.changedValueProposition() != null) b.setChangedValueProp(req.changedValueProposition());
        if (req.unresolvedQuestion() != null) b.setUnresolvedQuestion(req.unresolvedQuestion());
        if (req.intendedExperiment() != null) b.setIntendedExperiment(req.intendedExperiment());
        branchRepository.save(b);

        recordAudit(userId, projectId, "BRANCH_UPDATED");
        return toDto(project);
    }

    public BusinessProjectDto updateBranchStatus(String userId, String projectId, String bId, String status) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        if (status == null || !Set.of("active", "testing", "rejected", "paused", "archived", "suggested").contains(status)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid branch status; use promotion with linked experiment evidence.");
        }
        if ("promoted".equals(b.getStatus()) || "baseline".equals(b.getStatus())
                || b.getSupportingExperimentId() != null || b.getSupportingEvidenceId() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A promoted branch cannot change status.");
        }
        b.setStatus(status);
        branchRepository.save(b);

        addTimelineEvent(projectId, "Branch status changed", "Branch " + b.getName() + " set to " + status, "branch");
        recordAudit(userId, projectId, "BRANCH_STATUS_CHANGED");
        return toDto(project);
    }

    public BusinessProjectDto promoteBranch(String userId, String projectId, String bId, PromoteBranchReq req) {
        getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        // Serialize direction changes across seats and backend tasks.
        Project project = projectRepository.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));

        if ("promoted".equals(b.getStatus()) || "baseline".equals(b.getStatus())
                || b.getSupportingExperimentId() != null || b.getSupportingEvidenceId() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A previously promoted branch cannot be promoted again; create a new branch.");
        }
        if ("rejected".equals(b.getStatus()) || "archived".equals(b.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A rejected or archived branch cannot be promoted.");
        }
        List<Branch> allBranches = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        ensureBaselineBranch(project, allBranches);
        if (req == null || req.experimentId() == null || req.experimentId().isBlank()
                || req.evidenceId() == null || req.evidenceId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Branch promotion requires linked recorded experiment evidence.");
        }
        Experiment experiment = experimentRepository.findByIdAndProjectId(req.experimentId(), projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Experiment not found in project."));
        if (!"complete".equals(experiment.getStatus()) || experiment.getActualOutcome() == null
                || experiment.getActualOutcome().isBlank() || !safeList(experiment.getEvidenceGenerated()).contains(req.evidenceId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Branch promotion requires evidence linked to a completed experiment.");
        }
        Evidence evidence = evidenceRepository.findByIdAndProjectId(req.evidenceId(), projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Evidence not found in project."));
        if (!Set.of("customer_statement", "observed_behavior", "committed_value").contains(evidence.getEvidenceKind())
                || !Set.of("user_supplied", "contradictory", "verified").contains(evidence.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Branch promotion requires nonsynthetic recorded experiment evidence.");
        }

        b.setSupportingExperimentId(experiment.getId());
        b.setSupportingEvidenceId(evidence.getId());
        for (Branch previous : safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(projectId))) {
            if (!previous.getId().equals(b.getId()) && "promoted".equals(previous.getStatus())) {
                previous.setStatus("paused");
                branchRepository.save(previous);
            }
        }
        b.setStatus("promoted");
        branchRepository.save(b);

        if (b.getChangedTargetCustomer() != null && !b.getChangedTargetCustomer().isBlank()) {
            project.setTargetCustomer(b.getChangedTargetCustomer());
            project.setReplySynthesis(null);
        }

        addTimelineEvent(projectId, "Branch promoted", "Promoted branch " + b.getName() + " to main project direction.", "branch");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "BRANCH_PROMOTED");
        return toDto(projectRepository.save(project));
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BusinessProjectDto selectBranch(String userId, String projectId, String bId) {
        Project initialProject = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Branch initialBranch = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        validateBranchSelectable(initialBranch);

        IcpProfileDto preExtractedIcp = extractIcpWithBedrock(
                buildBranchProbeProject(initialProject, initialBranch.getChangedTargetCustomer(), initialBranch.getChangedValueProp()));

        return inTransaction(() -> {
            Project project = projectRepository.findByIdForUpdate(projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
            Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
            validateBranchSelectable(b);
            List<Branch> existing = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
            ensureBaselineBranch(project, existing);
            return activateBranchInternal(userId, project, b, preExtractedIcp);
        });
    }

    private void validateBranchSelectable(Branch b) {
        if ("baseline".equals(b.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Baseline snapshot is historical and cannot be activated directly; create a new branch.");
        }
        if ("promoted".equals(b.getStatus()) && (b.getSupportingExperimentId() != null || b.getSupportingEvidenceId() != null)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A previously promoted branch cannot be re-activated; create a new branch.");
        }
        if ("rejected".equals(b.getStatus()) || "archived".equals(b.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A rejected or archived branch cannot be activated directly; restore its status or create a new branch.");
        }
    }

    private Project buildBranchProbeProject(Project base, String changedTargetCustomer, String changedValueProp) {
        Project probe = new Project();
        probe.setName(base.getName());
        probe.setGeography(base.getGeography());
        probe.setBusinessCategory(base.getBusinessCategory());
        probe.setTargetCustomer(changedTargetCustomer != null && !changedTargetCustomer.isBlank()
                ? changedTargetCustomer.trim() : base.getTargetCustomer());
        String idea = changedValueProp != null && !changedValueProp.isBlank()
                ? changedValueProp.trim() : base.getOriginalIdea();
        probe.setOriginalIdea(idea);
        probe.setSubjectDescription(idea);
        return probe;
    }

    private BusinessProjectDto activateBranchInternal(String userId, Project project, Branch b, IcpProfileDto preExtractedIcp) {
        String projectId = project.getId();
        List<Branch> allBranches = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        for (Branch sibling : allBranches) {
            if (!sibling.getId().equals(b.getId())
                    && Set.of("active", "promoted", "suggested").contains(sibling.getStatus())) {
                sibling.setStatus("paused");
                branchRepository.save(sibling);
            }
        }
        b.setStatus("active");
        branchRepository.save(b);

        if (b.getChangedTargetCustomer() != null && !b.getChangedTargetCustomer().isBlank()) {
            project.setTargetCustomer(b.getChangedTargetCustomer().trim());
        }
        if (b.getChangedValueProp() != null && !b.getChangedValueProp().isBlank()) {
            String newValueProp = b.getChangedValueProp().trim();
            project.setOriginalIdea(newValueProp);
            project.setSubjectDescription(newValueProp);
        }

        // Clear stale reply synthesis and refresh ICP for the new branch direction
        project.setReplySynthesis(null);
        project.setReplyIdeaAdjustment(null);
        project.setReplySynthesisCount(0);
        project.setIcpIndustries(null);
        project.setIcpCompanySize(null);
        project.setIcpRevenueRange(null);
        project.setIcpTechnologySignals(null);
        project.setIcpTriggerSignals(null);
        project.setIcpLikelyPain(null);
        project.setIcpBuyerRole(null);
        autoPopulateIcpWithExtracted(project, preExtractedIcp);

        // Create new current and riskiest Hypothesis
        hypothesisRepository.clearCurrentForProject(projectId);
        hypothesisRepository.clearRiskiestForProject(projectId);
        Hypothesis h = new Hypothesis();
        h.setId(IdGenerator.newId());
        h.setProjectId(projectId);
        h.setCategory("demand");
        h.setStatement(firstNonBlank(b.getChangedValueProp(), project.getOriginalIdea(), b.getName()));
        h.setTargetCustomer(firstNonBlank(b.getChangedTargetCustomer(), project.getTargetCustomer()));
        h.setUnresolvedQuestion(firstNonBlank(
                b.getUnresolvedQuestion(),
                "Will " + firstNonBlank(b.getChangedTargetCustomer(), project.getTargetCustomer()) + " commit to this revised direction?"
        ));
        h.setChangedFromParent(b.getReason());
        h.setCurrent(true);
        h.setRiskiest(true);
        h.setStatus("untested");
        h.setConfidence(25);
        hypothesisRepository.save(h);

        // Create recommended Experiment linked to the new hypothesis with predeclared thresholds
        Experiment exp = new Experiment();
        exp.setId(IdGenerator.newId());
        exp.setProjectId(projectId);
        exp.setHypothesisId(h.getId());
        exp.setType(inferExperimentType(b.getIntendedExperiment(), b.getPivotType()));
        exp.setStatus("recommended");
        exp.setHypothesis(h.getStatement());
        exp.setMethod(firstNonBlank(b.getIntendedExperiment(), "Run a focused buyer commitment test for " + h.getTargetCustomer()));
        exp.setAudience(h.getTargetCustomer());
        exp.setExpectedOutcome("At least 15% positive buyer commitment or qualified pilot interest");
        exp.setTargetMetricLabel("Conversion / Reply Rate");
        exp.setTargetMetricValue(">= 15%");
        setDecisionRule(exp, BigDecimal.valueOf(15), BigDecimal.valueOf(5), 20, "percent");
        experimentRepository.save(exp);

        // Refresh an existing draft ValidationLandingPage copy or create a new draft aligned with the selected branch (preserving published/completed pages)
        List<LandingPage> pages = safeList(landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        LandingPage page = pages.stream()
                .filter(p -> "draft".equals(p.getState()))
                .findFirst()
                .orElse(null);
        if (page == null) {
            page = new LandingPage();
            page.setId(IdGenerator.newId());
            page.setProjectId(projectId);
            page.setState("draft");
            page.setSlug(IdGenerator.newId("v"));
        }
        page.setHypothesisId(h.getId());
        page.setAudience(h.getTargetCustomer());
        page.setHeadline(deriveLandingHeadline(b, project));
        page.setSubheadline(firstNonBlank(b.getReason(), "Built specifically for " + h.getTargetCustomer()));
        page.setValueProposition(firstNonBlank(b.getChangedValueProp(), project.getOriginalIdea()));
        page.setHypothesis(h.getStatement());
        landingPageRepository.save(page);

        addTimelineEvent(projectId, "Branch selected", "Activated branch '" + b.getName() + "' as the active testing direction.", "branch");
        recordAudit(userId, projectId, "BRANCH_SELECTED");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    private Branch ensureBaselineBranch(Project project, List<Branch> existingBranches) {
        for (Branch existing : existingBranches) {
            if ("baseline".equals(existing.getStatus()) || "baseline".equals(existing.getPivotType())) {
                return existing;
            }
        }
        Hypothesis activeHypothesis = hypothesisRepository.findCurrentByProjectId(project.getId()).orElse(null);
        Branch baseline = new Branch();
        baseline.setId(IdGenerator.newId());
        baseline.setCreatedAt(Instant.now());
        baseline.setProjectId(project.getId());
        baseline.setName("Baseline Direction");
        String hypSuffix = activeHypothesis != null && activeHypothesis.getStatement() != null && !activeHypothesis.getStatement().isBlank()
                ? " (Hypothesis: " + activeHypothesis.getStatement() + ")" : "";
        baseline.setReason("Initial baseline snapshot before pivot exploration" + hypSuffix);
        baseline.setChangedTargetCustomer(project.getTargetCustomer());
        baseline.setChangedValueProp(project.getOriginalIdea());
        baseline.setUnresolvedQuestion(activeHypothesis != null && activeHypothesis.getUnresolvedQuestion() != null && !activeHypothesis.getUnresolvedQuestion().isBlank()
                ? activeHypothesis.getUnresolvedQuestion()
                : project.getBiggestUnknown());
        baseline.setStatus("baseline");
        baseline.setPivotType("baseline");
        baseline.setVerdict(project.getDecision() != null ? project.getDecision() : "research_more");
        baseline.setConfidence(project.getConfidence());
        baseline.setAssumptionsChanged(List.of());
        branchRepository.save(baseline);
        return baseline;
    }

    private void maybeGeneratePivotBranches(Project project, String signalContext, Experiment triggeringExperiment) {
        if (project == null || project.getId() == null) return;
        boolean lowConfidence = project.getConfidence() < 45;
        boolean pivotDecision = "pivot".equals(project.getDecision()) || "pivot".equals(project.getRecommendedDecision());
        boolean failedTestDemand = ("test_demand".equals(project.getDecision()) || "test_demand".equals(project.getRecommendedDecision()))
                && triggeringExperiment != null && "failure".equals(triggeringExperiment.getResultOutcome());
        boolean failedExperiment = triggeringExperiment != null
                && ("failure".equals(triggeringExperiment.getResultOutcome()) || "pivot".equals(triggeringExperiment.getDecision()));
        if (!(lowConfidence || pivotDecision || failedTestDemand || failedExperiment)) {
            return;
        }

        List<Branch> existingBranches = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()));
        boolean hasPendingSuggested = existingBranches.stream().anyMatch(b -> "suggested".equals(b.getStatus()));
        if (hasPendingSuggested) {
            return;
        }

        Branch baseline = ensureBaselineBranch(project, existingBranches);
        String parentBranchId = existingBranches.stream()
                .filter(b -> "active".equals(b.getStatus()) || "promoted".equals(b.getStatus()))
                .map(Branch::getId)
                .findFirst()
                .orElse(baseline.getId());

        String currentTarget = resolveAudience(project);
        String currentIdea = firstNonBlank(project.getOriginalIdea(), project.getSubjectDescription(), project.getName(), "the solution");
        List<ReplyInsight> replies = safeList(replyInsightRepository.findByProjectId(project.getId()));
        ReplyInsight topObjection = replies.stream()
                .filter(r -> Set.of("price_concern", "timing_concern", "wrong_person", "objection", "negative").contains(r.getLabel()))
                .max(Comparator.comparingInt(ReplyInsight::getCount))
                .orElse(null);
        String topObjectionLabel = topObjection != null ? topObjection.getLabel() : null;
        String contradiction = firstNonBlank(
                project.getStrongestContradiction(),
                triggeringExperiment != null ? triggeringExperiment.getRationale() : null,
                triggeringExperiment != null ? triggeringExperiment.getActualOutcome() : null,
                project.getReplySynthesis(),
                "Weak buyer commitment on current positioning"
        );
        List<Evidence> contradictoryEvidence = safeList(evidenceRepository.findByProjectId(project.getId())).stream()
                .filter(e -> "contradictory".equals(e.getStatus()))
                .toList();

        List<Branch> generated = new ArrayList<>();

        // Branch 1: Narrower ICP Pivot
        String narrowerTarget = "wrong_person".equals(topObjectionLabel)
                ? "Operations & Budget Owners within " + currentTarget
                : "High-urgency teams within " + currentTarget + " with immediate workflow pain";
        Branch narrowerIcp = new Branch();
        narrowerIcp.setId(IdGenerator.newId());
        narrowerIcp.setCreatedAt(Instant.now());
        narrowerIcp.setProjectId(project.getId());
        narrowerIcp.setParentBranchId(parentBranchId);
        narrowerIcp.setPivotType("narrower_icp");
        narrowerIcp.setName("Narrower ICP: " + narrowerTarget);
        narrowerIcp.setReason("Low validation signal (" + signalContext + "). Narrowing ICP from '" + currentTarget + "' to isolate buyers with urgent budget and authority.");
        narrowerIcp.setAssumptionsChanged(List.of("target_customer", "buyer_urgency"));
        narrowerIcp.setChangedTargetCustomer(narrowerTarget);
        narrowerIcp.setChangedValueProp(currentIdea + " — tailored specifically for " + narrowerTarget);
        narrowerIcp.setUnresolvedQuestion("Do " + narrowerTarget + " experience this problem acutely enough to commit to a paid pilot?");
        narrowerIcp.setIntendedExperiment("Run 15-prospect targeted outreach + 5 discovery calls with " + narrowerTarget + " (success >= 20% reply-to-call)");
        narrowerIcp.setStatus("suggested");
        narrowerIcp.setVerdict("test_demand");
        narrowerIcp.setConfidence(25);
        generated.add(narrowerIcp);

        // Branch 2: Value Proposition / Pain Pivot
        String valuePropAngle = switch (topObjectionLabel != null ? topObjectionLabel : "") {
            case "price_concern" -> "ROI & Cost-Reduction Framing";
            case "timing_concern" -> "Immediate 48-Hour Quick-Win";
            case "wrong_person" -> "Executive-Ready Outcome Framing";
            default -> "Measurable Time-Savings Framing";
        };
        String reframedOffer = switch (topObjectionLabel != null ? topObjectionLabel : "") {
            case "price_concern" -> "Outcome-priced, low-commitment workflow for " + currentTarget + " focused on immediate measurable ROI";
            case "timing_concern" -> "Zero-migration 48-hour quick-win tool for " + currentTarget + " requiring no workflow overhaul";
            default -> "Focused pain-killer solution for " + currentTarget + " directly addressing: " + contradiction;
        };
        Branch valuePivot = new Branch();
        valuePivot.setId(IdGenerator.newId());
        valuePivot.setCreatedAt(Instant.now());
        valuePivot.setProjectId(project.getId());
        valuePivot.setParentBranchId(parentBranchId);
        valuePivot.setPivotType("value_proposition");
        valuePivot.setName("Value Prop Pivot: " + valuePropAngle);
        valuePivot.setReason("Reframes offer to address strongest contradiction/objection: " + contradiction);
        valuePivot.setAssumptionsChanged(List.of("value_proposition", "pain_framing"));
        valuePivot.setChangedTargetCustomer(currentTarget);
        valuePivot.setChangedValueProp(reframedOffer);
        valuePivot.setUnresolvedQuestion("Does reframing around " + valuePropAngle.toLowerCase(Locale.ROOT) + " overcome '" + (topObjectionLabel != null ? topObjectionLabel.replace('_', ' ') : "buyer hesitation") + "'?");
        valuePivot.setIntendedExperiment("Run landing page & 10-prospect outreach copy test with " + valuePropAngle + " headline (success >= 10% CTA conversion)");
        valuePivot.setStatus("suggested");
        valuePivot.setVerdict("test_demand");
        valuePivot.setConfidence(25);
        generated.add(valuePivot);

        // Branch 3: Channel / Offer Wedge Pivot
        Branch channelWedge = new Branch();
        channelWedge.setId(IdGenerator.newId());
        channelWedge.setCreatedAt(Instant.now());
        channelWedge.setProjectId(project.getId());
        channelWedge.setParentBranchId(parentBranchId);
        channelWedge.setPivotType("channel_wedge");
        channelWedge.setName("Offer Wedge: 7-Day Concierge Diagnostic");
        channelWedge.setReason("Reduces adoption friction and upfront commitment risk after weak conversion signal.");
        channelWedge.setAssumptionsChanged(List.of("acquisition_channel", "offer_wedge"));
        channelWedge.setChangedTargetCustomer(currentTarget);
        channelWedge.setChangedValueProp("Done-for-you 7-day diagnostic & concierge onboarding wedge for " + currentTarget + " before full platform commitment");
        channelWedge.setUnresolvedQuestion("Will " + currentTarget + " commit to a 1-week concierge diagnostic before adopting self-serve software?");
        channelWedge.setIntendedExperiment("Offer a 7-day concierge diagnostic via direct LinkedIn/community outreach to 10 prospects (success >= 3 booked audits)");
        channelWedge.setStatus("suggested");
        channelWedge.setVerdict("test_demand");
        channelWedge.setConfidence(25);
        generated.add(channelWedge);

        // Branch 4 (Optional): Adjacent Segment Pivot when contradictory evidence points to an adjacent vertical
        boolean includeAdjacent = !contradictoryEvidence.isEmpty()
                || (topObjectionLabel != null && Set.of("wrong_person", "objection", "negative").contains(topObjectionLabel))
                || (project.getReplySynthesis() != null && !project.getReplySynthesis().isBlank())
                || failedExperiment;
        if (includeAdjacent) {
            String adjacentTarget = "Mid-market B2B service & agency teams adjacent to " + currentTarget;
            Branch adjacent = new Branch();
            adjacent.setId(IdGenerator.newId());
            adjacent.setCreatedAt(Instant.now());
            adjacent.setProjectId(project.getId());
            adjacent.setParentBranchId(parentBranchId);
            adjacent.setPivotType("adjacent_segment");
            adjacent.setName("Adjacent Segment: Service & Agency Teams");
            adjacent.setReason("Contradictory evidence suggests current segment lacks urgency; testing adjacent vertical with recurring client delivery pain.");
            adjacent.setAssumptionsChanged(List.of("market_segment", "distribution_channel"));
            adjacent.setChangedTargetCustomer(adjacentTarget);
            adjacent.setChangedValueProp("Repeatable client-delivery & validation workflow built for " + adjacentTarget);
            adjacent.setUnresolvedQuestion("Does the adjacent segment have higher willingness-to-pay and faster sales cycles than " + currentTarget + "?");
            adjacent.setIntendedExperiment("Run a 10-prospect outreach batch + landing page variant targeting " + adjacentTarget + " (success >= 2 pilot commitments)");
            adjacent.setStatus("suggested");
            adjacent.setVerdict("test_demand");
            adjacent.setConfidence(25);
            generated.add(adjacent);
        }

        for (Branch candidate : generated) {
            branchRepository.save(candidate);
        }
        addTimelineEvent(project.getId(), "Pivot branches suggested",
                "Generated " + generated.size() + " candidate pivot directions after low validation signal (" + signalContext + ").", "branch");
    }

    private String inferExperimentType(String intendedExperiment, String pivotType) {
        String combined = (firstNonBlank(intendedExperiment, "") + " " + firstNonBlank(pivotType, "")).toLowerCase(Locale.ROOT);
        if (combined.contains("landing") || combined.contains("headline") || combined.contains("cta")) {
            return "landing_page";
        }
        if (combined.contains("interview") || combined.contains("discovery") || combined.contains("audit")) {
            return "interview";
        }
        return "outreach";
    }

    private String deriveLandingHeadline(Branch b, Project project) {
        String valueProp = firstNonBlank(b.getChangedValueProp(), project.getOriginalIdea(), b.getName());
        if (valueProp.length() <= 80) return valueProp;
        return valueProp.substring(0, 77).trim() + "...";
    }

    private void requireRecordedExperimentEvidence(String projectId) {
        List<Experiment> experiments = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        Set<String> observedEvidenceIds = experiments.stream()
                .filter(experiment -> "complete".equals(experiment.getStatus())
                        && experiment.getActualOutcome() != null && !experiment.getActualOutcome().isBlank())
                .flatMap(experiment -> safeList(experiment.getEvidenceGenerated()).stream())
                .collect(java.util.stream.Collectors.toSet());
        boolean grounded = safeList(evidenceRepository.findByProjectId(projectId)).stream()
                .anyMatch(evidence -> observedEvidenceIds.contains(evidence.getId())
                        && Set.of("customer_statement", "observed_behavior", "committed_value").contains(evidence.getEvidenceKind())
                        && Set.of("user_supplied", "contradictory", "verified").contains(evidence.getStatus()));
        if (!grounded) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A pivot, pause, stop, or branch promotion requires recorded experiment evidence in this project.");
        }
    }

    // ==========================================
    // PROSPECTS & OUTREACH (delegated to ProjectOutreachService & ReplySynthesisService)
    // ==========================================

    public BusinessProjectDto updateProspectState(String userId, String projectId, String pId, String state, String verificationState, String recipientEmail) {
        Project project = getProjectOutreachService().updateProspectState(userId, projectId, pId, state, verificationState, recipientEmail);
        return toDto(project);
    }

    public BusinessProjectDto saveOutreachMessage(String userId, String projectId, SaveOutreachMessageReq req) {
        Project project = getProjectOutreachService().saveOutreachMessage(userId, projectId, req);
        return toDto(project);
    }

    public BusinessProjectDto updateOutreachMessageState(String userId, String projectId, String msgId, String reviewState) {
        Project project = getProjectOutreachService().updateOutreachMessageState(userId, projectId, msgId, reviewState);
        return toDto(project);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ProjectController.DraftOutreachMessageRes draftOutreachMessage(
            String userId,
            String projectId,
            String prospectId,
            ProjectController.DraftOutreachMessageReq req
    ) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Prospect prospect = prospectRepository.findByIdAndProjectId(prospectId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));

        Campaign campaign = null;
        if (req != null && !isBlankText(req.campaignId())) {
            campaign = campaignRepository.findByIdAndProjectId(req.campaignId(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));
        } else {
            List<Campaign> existing = safeList(campaignRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
            campaign = existing.stream()
                    .filter(c -> c.getStatus() != null && Set.of("draft", "ready", "paused").contains(c.getStatus().toLowerCase(Locale.ROOT)))
                    .findFirst()
                    .orElse(null);
        }

        if (researchLimiter != null) {
            SharedRateLimiter.Decision decision = researchLimiter.consume(
                    "research-workspace:" + project.getUserId(), maxResearchPerWorkspace);
            if (!decision.allowed()) {
                HttpHeaders headers = new HttpHeaders();
                headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()));
                throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                        "Research limit reached. Retry in " + decision.retryAfterSeconds() + " seconds.") {
                    @Override
                    public HttpHeaders getHeaders() {
                        return headers;
                    }
                };
            }
        }
        if (subscriptionService != null) {
            inTransactionWithoutResult(() -> subscriptionService.consumeCredits(project.getUserId(), 1));
        }

        Hypothesis activeHyp = hypothesisRepository.findCurrentByProjectId(projectId)
                .orElseGet(() -> {
                    List<Hypothesis> hypotheses = safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId));
                    return hypotheses.isEmpty() ? null : hypotheses.get(0);
                });

        String resolvedAudience = resolveAudienceFromProject(project);
        String originalIdea = firstNonBlank(project.getOriginalIdea(), project.getSubjectDescription(), project.getName(), "our product");
        String icpPain = firstNonBlank(
                project.getIcpLikelyPain(),
                campaign != null ? campaign.getPainHypothesis() : null,
                prospect.getProbablePain(),
                "manual workflow bottlenecks"
        );
        String hypothesisStatement = activeHyp != null ? firstNonBlank(activeHyp.getStatement()) : "";
        String tone = firstNonBlank(
                req != null ? req.tone() : null,
                campaign != null ? campaign.getTone() : null,
                "direct"
        ).toLowerCase(Locale.ROOT);
        String campaignAsk = firstNonBlank(
                campaign != null ? campaign.getAsk() : null,
                "10-minute feedback call or early pilot"
        );

        String company = safeOutreachField(prospect.getCompany(), "your team");
        String suggestedBuyer = safeOutreachField(prospect.getSuggestedBuyer(), resolvedAudience);
        String industry = safeOutreachField(prospect.getIndustry(), "");
        String reasonForFit = safeOutreachField(prospect.getReasonForFit(), "");

        ProjectController.DraftOutreachMessageRes aiDraft = draftOutreachWithBedrock(
                project, resolvedAudience, originalIdea, icpPain, hypothesisStatement,
                company, suggestedBuyer, industry, reasonForFit, campaignAsk, tone
        );
        if (aiDraft != null) {
            return aiDraft;
        }
        return buildDeterministicOutreachDraft(
                project, resolvedAudience, originalIdea, icpPain, hypothesisStatement,
                company, suggestedBuyer, industry, reasonForFit, campaignAsk, tone
        );
    }

    private ProjectController.DraftOutreachMessageRes draftOutreachWithBedrock(
            Project project,
            String resolvedAudience,
            String originalIdea,
            String icpPain,
            String hypothesisStatement,
            String company,
            String suggestedBuyer,
            String industry,
            String reasonForFit,
            String campaignAsk,
            String tone
    ) {
        BedrockRuntimeClient client = resolveBedrockClient();
        if (client == null) return null;
        String attemptId = null;
        boolean accounted = false;
        try {
            String prompt = "Write a personalized B2B outreach email as strict JSON with keys \"subject\" and \"body\" only.\n"
                    + "Constraints:\n"
                    + "- Body must be <= 120 words, plain text, no placeholders like [Name], no 'undefined', no 'Target audience', no 'Finance Operations' unless explicitly in the inputs.\n"
                    + "- Include a concrete 10-minute feedback call or early pilot CTA.\n"
                    + "- Tone: " + tone + "\n"
                    + "Product / Idea: " + originalIdea + "\n"
                    + "Resolved ICP Audience: " + resolvedAudience + "\n"
                    + "Likely Pain: " + icpPain + "\n"
                    + (hypothesisStatement.isBlank() ? "" : "Active Hypothesis: " + hypothesisStatement + "\n")
                    + "Campaign Ask: " + campaignAsk + "\n"
                    + "Prospect Company: " + company + "\n"
                    + "Prospect Role/Buyer: " + suggestedBuyer + "\n"
                    + (industry.isBlank() ? "" : "Prospect Industry: " + industry + "\n")
                    + (reasonForFit.isBlank() ? "" : "Reason for Fit: " + reasonForFit + "\n");

            if (aiCallBudgetService != null) {
                attemptId = aiCallBudgetService.begin("bedrock-outreach-draft", icpBedrockModel, prompt.length(), 384, 0);
            }

            ConverseRequest request = ConverseRequest.builder()
                    .modelId(icpBedrockModel)
                    .system(SystemContentBlock.builder()
                            .text("Return valid JSON only with keys \"subject\" and \"body\" without markdown fences or prose.")
                            .build())
                    .messages(Message.builder()
                            .role(ConversationRole.USER)
                            .content(ContentBlock.fromText(prompt))
                            .build())
                    .inferenceConfig(InferenceConfiguration.builder()
                            .maxTokens(384)
                            .temperature(0.35f)
                            .build())
                    .build();

            ConverseResponse response = client.converse(request);
            if (response == null || response.output() == null || response.output().message() == null) {
                return null;
            }
            if (aiCallBudgetService != null && attemptId != null) {
                var usage = response.usage();
                boolean hasUsage = usage != null && usage.inputTokens() != null && usage.outputTokens() != null;
                long inTokens = hasUsage ? usage.inputTokens() : 0L;
                long outTokens = hasUsage ? usage.outputTokens() : 0L;
                aiCallBudgetService.complete(attemptId, inTokens, outTokens, 0, hasUsage);
                accounted = true;
            }
            StringBuilder sb = new StringBuilder();
            for (ContentBlock block : response.output().message().content()) {
                if (block.text() != null) sb.append(block.text());
            }
            String raw = sb.toString().trim();
            if (raw.startsWith("```")) {
                raw = raw.replaceAll("^```(?:json)?\\s*", "").replaceAll("\\s*```$", "").trim();
            }
            if (raw.isBlank()) return null;
            JsonNode node = replyJson.readTree(raw);
            String subject = readJsonText(node, "subject");
            String body = readJsonText(node, "body");
            if (subject == null || body == null) return null;
            return new ProjectController.DraftOutreachMessageRes(subject, body);
        } catch (Exception ex) {
            log.warn("Bedrock outreach draft unavailable or failed, falling back to deterministic draft: {}", ex.getMessage());
            if (metrics != null) metrics.recordAiProviderFailure();
            return null;
        } finally {
            if (!accounted && aiCallBudgetService != null && attemptId != null) {
                aiCallBudgetService.fail(attemptId);
            }
        }
    }

    private ProjectController.DraftOutreachMessageRes buildDeterministicOutreachDraft(
            Project project,
            String resolvedAudience,
            String originalIdea,
            String icpPain,
            String hypothesisStatement,
            String company,
            String suggestedBuyer,
            String industry,
            String reasonForFit,
            String campaignAsk,
            String tone
    ) {
        String projectName = firstNonBlank(project.getName(), "Anlyzr");
        String greetingName = extractFirstName(suggestedBuyer);
        String greeting = greetingName.isBlank() ? "Hi there," : "Hi " + greetingName + ",";

        String ideaSnippet = trimToSentence(originalIdea, 120);
        String painSnippet = trimToSentence(icpPain, 110);
        String audienceSnippet = safeOutreachField(resolvedAudience, "Operations & Product Lead");
        String fitSnippet = !reasonForFit.isBlank()
                ? trimToSentence(reasonForFit, 100)
                : (!industry.isBlank() ? "Given your work in " + industry + " at " + company : "Given what your team is building at " + company);
        if (!fitSnippet.endsWith(".")) fitSnippet += ".";

        String cta = campaignAsk.toLowerCase(Locale.ROOT).contains("10")
                ? campaignAsk
                : "a quick 10-minute feedback call or early pilot";

        String subject;
        String body;
        if ("consultative".equals(tone)) {
            subject = "Quick question on " + company + " & " + projectName;
            body = greeting + "\n\n"
                    + fitSnippet + " We're researching how " + audienceSnippet + " teams handle " + decapitalize(painSnippet) + ".\n\n"
                    + (!hypothesisStatement.isBlank() ? trimToSentence(hypothesisStatement, 100) + " " : "")
                    + "We're working on " + decapitalize(ideaSnippet) + " and would value your perspective. "
                    + "Would you be open to " + cta + " this week?";
        } else if ("curious".equals(tone)) {
            subject = company + " — quick question on " + trimToWords(painSnippet, 6);
            body = greeting + "\n\n"
                    + "I noticed " + company + (!industry.isBlank() ? " (" + industry + ")" : "") + " and had a quick question: "
                    + "how is your team currently tackling " + decapitalize(painSnippet) + "?\n\n"
                    + "We're validating " + decapitalize(ideaSnippet) + " with " + audienceSnippet + ". "
                    + "Open to a 10-minute feedback chat or early pilot?";
        } else {
            subject = projectName + " for " + company + " — 10-min feedback?";
            body = greeting + "\n\n"
                    + "We're building " + decapitalize(ideaSnippet) + " for " + audienceSnippet + " to solve " + decapitalize(painSnippet) + ". "
                    + fitSnippet + "\n\n"
                    + "Would you be open to a 10-minute feedback call or trying an early pilot at " + company + "?";
        }

        return new ProjectController.DraftOutreachMessageRes(
                sanitizeOutreachText(subject),
                sanitizeOutreachText(body)
        );
    }

    private String safeOutreachField(String value, String fallback) {
        if (value == null || value.isBlank()) return fallback;
        String trimmed = value.trim();
        String lower = trimmed.toLowerCase(Locale.ROOT);
        if (lower.equals("undefined") || lower.equals("null") || lower.equals("target audience")
                || lower.equals("finance operations") || lower.equals("n/a")) {
            return fallback;
        }
        return trimmed;
    }

    private String sanitizeOutreachText(String text) {
        if (text == null) return "";
        return text
                .replaceAll("(?i)\\bfinance operations\\b", "operations teams")
                .replaceAll("(?i)\\btarget audience\\b", "prospects")
                .replaceAll("(?i)\\bundefined\\b", "your team")
                .trim();
    }

    private String extractFirstName(String suggestedBuyer) {
        if (suggestedBuyer == null || suggestedBuyer.isBlank()) return "";
        String cleaned = suggestedBuyer.trim();
        int paren = cleaned.indexOf('(');
        if (paren > 0) {
            cleaned = cleaned.substring(0, paren).trim();
            String[] parts = cleaned.split("\\s+");
            if (parts.length > 0 && !parts[0].isBlank()) return parts[0];
        }
        return "";
    }

    private String trimToSentence(String text, int maxLen) {
        if (text == null) return "";
        String clean = text.trim().replaceAll("\\s+", " ");
        if (clean.length() <= maxLen) return clean;
        return clean.substring(0, maxLen - 3).trim() + "...";
    }

    private String trimToWords(String text, int maxWords) {
        if (text == null || text.isBlank()) return "";
        String[] words = text.trim().split("\\s+");
        if (words.length <= maxWords) return text.trim();
        return String.join(" ", Arrays.copyOf(words, maxWords));
    }

    private String decapitalize(String text) {
        if (text == null || text.isEmpty()) return "";
        if (text.length() > 1 && Character.isUpperCase(text.charAt(0)) && Character.isUpperCase(text.charAt(1))) {
            return text;
        }
        return Character.toLowerCase(text.charAt(0)) + text.substring(1);
    }

    public BusinessProjectDto recordCampaignReplies(String userId, String projectId, String campaignId, List<ReplyReq> replies) {
        Project project = getProjectOutreachService().recordCampaignReplies(userId, projectId, campaignId, replies);
        maybeGeneratePivotBranches(project, "outreach_replies", null);
        return toDto(projectRepository.save(project));
    }

    public void recordInboundReply(String projectId, String campaignId, ReplyReq reply) {
        getProjectOutreachService().recordInboundReply(projectId, campaignId, reply);
    }

    /** One paid call per changed reply set, only when the owner requests synthesis. */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public BusinessProjectDto synthesizeReplies(String userId, String projectId) {
        Project project = getReplySynthesisService().synthesizeReplies(
                userId, projectId, replyAiKey, replyAiModel, replyAiUrl, outreachEnabled, aiCallBudgetService);
        return inTransaction(() -> {
            maybeGeneratePivotBranches(project, "reply_synthesis", null);
            return toDto(projectRepository.save(project));
        });
    }

    // ==========================================
    // LANDING PAGES & PUBLIC SERVICE
    // ==========================================

    public BusinessProjectDto updateLandingPage(String userId, String projectId, String pageId, LandingPageDto updates) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Optional<LandingPage> pageOpt = landingPageRepository.findByIdAndProjectId(pageId, projectId);
        LandingPage page;
        if (pageOpt.isEmpty()) {
            if (landingPageRepository.existsById(pageId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found");
            }
            Subscription sub = subscriptionRepository.findByUserId(project.getUserId()).orElse(null);
            if (sub == null || "free".equalsIgnoreCase(sub.getTier()) || !dev.anlyzr.api.subscription.SubscriptionService.isEntitlementActive(sub)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Creating landing pages requires a Builder subscription or higher.");
            }
            subscriptionService.consumeCredits(project.getUserId(), 1);
            page = new LandingPage();
            page.setId(pageId);
            page.setProjectId(projectId);
            page.setState("draft");
            page.setSlug(IdGenerator.newId("v"));
            hypothesisRepository.findCurrentByProjectId(projectId).ifPresent(h -> page.setHypothesisId(h.getId()));
        } else {
            page = pageOpt.get();
        }

        if (updates.hypothesis() != null) page.setHypothesis(updates.hypothesis());
        else if (page.getHypothesis() == null) page.setHypothesis(project.getOriginalIdea() != null ? project.getOriginalIdea() : "Validation Hypothesis");

        if (updates.audience() != null && !isGenericOrBlankAudience(updates.audience(), project.getGeography())) {
            page.setAudience(updates.audience().trim());
        } else if (isGenericOrBlankAudience(page.getAudience(), project.getGeography())) {
            page.setAudience(resolveAudience(project));
        }

        if (updates.headline() != null) page.setHeadline(updates.headline());
        else if (page.getHeadline() == null) page.setHeadline("Validation Landing Page");
        if (updates.subheadline() != null) page.setSubheadline(updates.subheadline());
        if (updates.valueProposition() != null) page.setValueProposition(updates.valueProposition());
        if (updates.valuePropBullets() != null) page.setValuePropBullets(updates.valuePropBullets());
        if (updates.cta() != null) page.setCta(updates.cta());
        if (updates.trustElements() != null) page.setTrustElements(updates.trustElements());
        if (updates.trustDisclaimerText() != null) page.setTrustDisclaimerText(updates.trustDisclaimerText());
        if (updates.pricingSignal() != null) page.setPricingSignal(updates.pricingSignal());
        if (updates.successCriteria() != null) page.setSuccessCriteria(updates.successCriteria());

        landingPageRepository.save(page);
        recordAudit(userId, projectId, pageOpt.isEmpty() ? "LANDING_PAGE_CREATED" : "LANDING_PAGE_UPDATED");
        return toDto(project);
    }

    public BusinessProjectDto publishLandingPage(String userId, String projectId, String pageId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        Subscription sub = subscriptionRepository.findByUserId(project.getUserId()).orElse(null);
        if (sub == null || "free".equalsIgnoreCase(sub.getTier()) || !dev.anlyzr.api.subscription.SubscriptionService.isEntitlementActive(sub)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Publishing landing pages requires a Builder subscription or higher.");
        }

        if (page.getSlug() == null || page.getSlug().isBlank()) {
            page.setSlug(IdGenerator.newId("v"));
        }
        page.setState("published");
        page.setPublishedAt(Instant.now());
        landingPageRepository.save(page);

        addTimelineEvent(projectId, "Validation landing page published", "Published landing page at /v/" + page.getSlug(), "experiment");
        evaluateAndApplyVerdict(project);
        BusinessProjectDto result = toDto(projectRepository.save(project));
        recordAudit(userId, projectId, "LANDING_PAGE_PUBLISHED");
        return result;
    }

    public record SmokeTestLaunchResult(
            BusinessProjectDto project,
            String experimentId,
            String hypothesisId,
            String landingPageId,
            String slug,
            String publicUrl,
            int minimumSampleSize,
            String successThreshold,
            BigDecimal successThresholdPercent
    ) {}

    @Transactional
    public SmokeTestLaunchResult launchSmokeTest(
            String userId,
            String projectId,
            String hypothesisId,
            String headline,
            String subheadline,
            List<String> bullets,
            String ctaLabel,
            int minimumSampleSize,
            String successThresholdLabel,
            BigDecimal numericSuccessThreshold,
            String requestedSlug
    ) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        int minSample = Math.max(5, minimumSampleSize);
        BigDecimal successVal = (numericSuccessThreshold != null && numericSuccessThreshold.compareTo(BigDecimal.ZERO) > 0)
                ? numericSuccessThreshold
                : BigDecimal.TEN;
        BigDecimal failureVal = successVal.divide(BigDecimal.valueOf(3), 2, RoundingMode.HALF_UP);
        if (failureVal.compareTo(successVal) >= 0) {
            failureVal = BigDecimal.ZERO;
        }
        String resolvedThresholdLabel = (successThresholdLabel != null && !successThresholdLabel.isBlank())
                ? successThresholdLabel.trim()
                : successVal.stripTrailingZeros().toPlainString() + "% CTA conversion";

        List<Hypothesis> allHypotheses = safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId));
        Hypothesis targetHyp;
        if (hypothesisId != null && !hypothesisId.isBlank()) {
            targetHyp = hypothesisRepository.findByIdAndProjectId(hypothesisId.trim(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found in project"));
        } else {
            targetHyp = allHypotheses.stream()
                    .filter(h -> h.isRiskiest() && "untested".equalsIgnoreCase(h.getStatus()))
                    .findFirst()
                    .or(() -> allHypotheses.stream().filter(h -> "untested".equalsIgnoreCase(h.getStatus())).findFirst())
                    .or(() -> allHypotheses.stream().filter(Hypothesis::isRiskiest).findFirst())
                    .or(() -> allHypotheses.stream().filter(Hypothesis::isCurrent).findFirst())
                    .orElse(allHypotheses.isEmpty() ? null : allHypotheses.get(0));
            if (targetHyp == null) {
                targetHyp = new Hypothesis();
                targetHyp.setProjectId(projectId);
                targetHyp.setCategory("demand");
                targetHyp.setStatement(initialHypothesis(project));
                targetHyp.setTargetCustomer(resolveAudience(project));
                targetHyp.setUnresolvedQuestion(initialQuestion(project));
                targetHyp.setStatus("untested");
                targetHyp.setCurrent(true);
                targetHyp.setRiskiest(true);
                targetHyp = hypothesisRepository.save(targetHyp);
            }
        }

        String audience = resolveAudience(project);
        final String targetHypId = targetHyp.getId();
        List<Experiment> existingExperiments = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        Experiment exp = existingExperiments.stream()
                .filter(e -> !"complete".equalsIgnoreCase(e.getStatus())
                        && targetHypId.equals(e.getHypothesisId())
                        && ("landing_page".equalsIgnoreCase(e.getType()) || "smoke_test".equalsIgnoreCase(e.getType())))
                .findFirst()
                .or(() -> existingExperiments.stream()
                        .filter(e -> Set.of("recommended", "draft").contains(e.getStatus())
                                && targetHypId.equals(e.getHypothesisId()))
                        .findFirst())
                .orElseGet(Experiment::new);

        boolean isNewExp = exp.getId() == null;
        if (isNewExp) {
            exp.setId(IdGenerator.newId());
        }
        exp.setProjectId(projectId);
        exp.setHypothesisId(targetHypId);
        exp.setType("landing_page");
        exp.setStatus("running");
        if (exp.getStartDate() == null) {
            exp.setStartDate(Instant.now());
        }
        exp.setHypothesis(targetHyp.getStatement());
        exp.setAudience(audience);
        exp.setMethod("Smoke-test landing page: \"" + headline.trim() + "\" (" + ctaLabel.trim() + ")");
        exp.setExpectedOutcome(resolvedThresholdLabel + " across at least " + minSample + " visitors");
        exp.setTargetMetricLabel("CTA Conversion Rate");
        exp.setTargetMetricValue(resolvedThresholdLabel);
        setDecisionRule(exp, successVal, failureVal, minSample, "percent");
        exp = experimentRepository.save(exp);

        List<LandingPage> existingPages = safeList(landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        LandingPage page = existingPages.stream()
                .filter(p -> targetHypId.equals(p.getHypothesisId()))
                .findFirst()
                .orElse(existingPages.isEmpty() ? null : existingPages.get(0));
        if (page == null) {
            page = new LandingPage();
            page.setId(IdGenerator.newId());
            page.setProjectId(projectId);
        }

        if (requestedSlug != null && !requestedSlug.isBlank()) {
            String normalizedSlug = requestedSlug.trim().toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9-]+", "-")
                    .replaceAll("-{2,}", "-")
                    .replaceAll("^-|-$", "");
            if (normalizedSlug.isBlank() || normalizedSlug.length() > 120) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid landing page slug");
            }
            final String currentPageId = page.getId();
            landingPageRepository.findBySlug(normalizedSlug).ifPresent(other -> {
                if (!other.getId().equals(currentPageId)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Landing page slug is already in use: " + normalizedSlug);
                }
            });
            page.setSlug(normalizedSlug);
        } else if (page.getSlug() == null || page.getSlug().isBlank()) {
            page.setSlug(IdGenerator.newId("v"));
        }

        page.setHypothesisId(targetHypId);
        page.setHypothesis(targetHyp.getStatement());
        page.setAudience(audience);
        page.setHeadline(headline.trim());
        page.setSubheadline(subheadline.trim());
        page.setValueProposition(firstNonBlank(subheadline.trim(), project.getOriginalIdea()));
        if (bullets != null) {
            page.setValuePropBullets(new ArrayList<>(bullets.stream()
                    .filter(Objects::nonNull)
                    .map(String::trim)
                    .filter(s -> !s.isBlank())
                    .toList()));
        }
        page.setCta(ctaLabel.trim());
        page.setSuccessCriteria(resolvedThresholdLabel + " (min sample: " + minSample + ")");
        page.setState("published");
        page.setPublishedAt(Instant.now());
        page = landingPageRepository.save(page);
        syncLandingPageOutcomeToExperiments(page);

        addTimelineEvent(projectId, "Validation landing page published",
                "Published smoke-test landing page at /v/" + page.getSlug() + " linked to experiment " + exp.getId(),
                "experiment");
        evaluateAndApplyVerdict(project);
        BusinessProjectDto updatedProject = toDto(projectRepository.save(project));

        if (audit != null) {
            audit.record(userId, projectId, isNewExp ? "EXPERIMENT_CREATED" : "EXPERIMENT_UPDATED", "EXPERIMENT", exp.getId(), "SUCCEEDED");
            audit.record(userId, projectId, "LANDING_PAGE_PUBLISHED", "LANDING_PAGE", page.getId(), "SUCCEEDED");
            audit.record(userId, projectId, "SMOKE_TEST_LAUNCHED", "PROJECT", projectId, "SUCCEEDED");
        }

        return new SmokeTestLaunchResult(
                updatedProject,
                exp.getId(),
                targetHypId,
                page.getId(),
                page.getSlug(),
                "/v/" + page.getSlug(),
                minSample,
                resolvedThresholdLabel,
                successVal
        );
    }

    public BusinessProjectDto unpublishLandingPage(String userId, String projectId, String pageId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        page.setState("draft");
        landingPageRepository.save(page);

        addTimelineEvent(projectId, "Validation landing page unpublished", "Reverted landing page to draft state.", "experiment");
        evaluateAndApplyVerdict(project);
        BusinessProjectDto result = toDto(projectRepository.save(project));
        recordAudit(userId, projectId, "LANDING_PAGE_UNPUBLISHED");
        return result;
    }

    @Transactional(readOnly = true)
    public List<PublicCtaSubmissionDto> getLandingPageSubmissions(String userId, String projectId, String pageId) {
        return getLandingPageSubmissions(userId, projectId, pageId, 200);
    }

    @Transactional(readOnly = true)
    public List<PublicCtaSubmissionDto> getLandingPageSubmissions(String userId, String projectId, String pageId, int limit) {
        getProjectForPermission(userId, projectId, TeamPermission.PROJECT_READ);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        int boundedLimit = Math.max(1, Math.min(limit, 500));
        List<PublicCtaSubmission> submissions = ctaSubmissionRepository.findByPageIdOrderByCreatedAtDesc(
                page.getId(), org.springframework.data.domain.PageRequest.of(0, boundedLimit));
        if (submissions == null || submissions.isEmpty()) {
            List<PublicCtaSubmission> fallback = ctaSubmissionRepository.findByPageId(page.getId());
            submissions = fallback == null ? List.of() : fallback.stream().limit(boundedLimit).toList();
        }

        return submissions.stream()
                .map(s -> new PublicCtaSubmissionDto(
                        s.getId(),
                        s.getPageId(),
                        s.getEmail(),
                        s.getName(),
                        s.getAction(),
                        s.getNotes(),
                        s.getCreatedAt() != null ? s.getCreatedAt().toString() : Instant.now().toString()
                ))
                .toList();
    }

    public BusinessProjectDto recordLandingPageMetrics(String userId, String projectId, String pageId, LandingMetricsReq metrics) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (metrics == null || metrics.visitors() < 0 || metrics.signups() < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Visitors and signups must be 0 or greater");
        }
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        page.setVisitorCount(metrics.visitors());
        page.setSignupCount(metrics.signups());
        page.setState("complete");
        landingPageRepository.save(page);

        double conversionRate = metrics.visitors() > 0 ? (metrics.signups() * 100.0) / metrics.visitors() : 0.0;
        String formattedRate = String.format(Locale.ROOT, "%.1f", conversionRate);
        String resolvedStatus = (metrics.status() != null && !metrics.status().isBlank())
                ? metrics.status().trim()
                : (conversionRate < 1.5 ? "contradictory" : "verified");
        String resolvedDimension = (metrics.dimension() != null && !metrics.dimension().isBlank())
                ? metrics.dimension().trim()
                : (page.getPricingSignal() != null && !page.getPricingSignal().isBlank() ? "willingness_to_pay" : "demand");
        String headlineLabel = page.getHeadline() != null && !page.getHeadline().isBlank()
                ? page.getHeadline()
                : "Validation Landing Page";
        String resolvedClaimText = (metrics.claimText() != null && !metrics.claimText().isBlank())
                ? metrics.claimText().trim()
                : "Landing page test for \"" + headlineLabel + "\" yielded " + metrics.signups()
                  + " signups from " + metrics.visitors() + " visitors (" + formattedRate + "% conversion rate).";

        Instant now = Instant.now();
        Source src = new Source();
        src.setId(IdGenerator.newId());
        src.setCapturedAt(now);
        src.setProjectId(projectId);
        src.setTitle("Landing Page Results (" + headlineLabel + ")");
        src.setType("analytics_event");
        src.setPublisher("Validation Landing Page Experiment");
        src.setStatus(resolvedStatus);
        src.setKind("observed_behavior");
        src.setProvenance("real_observed");
        src.setNote(metrics.notes() != null && !metrics.notes().isBlank()
                ? metrics.notes().trim()
                : metrics.signups() + " signups out of " + metrics.visitors() + " visitors (" + formattedRate + "% conversion rate).");
        Source savedSrc = sourceRepository.save(src);
        String srcId = savedSrc != null && savedSrc.getId() != null ? savedSrc.getId() : src.getId();

        Claim cl = new Claim();
        cl.setId(IdGenerator.newId());
        cl.setProjectId(projectId);
        cl.setText(resolvedClaimText);
        cl.setAssumptionType(resolvedDimension);
        cl.setConfidence("verified".equals(resolvedStatus) ? 80 : 30);
        cl.setStatus(resolvedStatus);
        Claim savedCl = claimRepository.save(cl);
        String clId = savedCl != null && savedCl.getId() != null ? savedCl.getId() : cl.getId();

        Evidence ev = new Evidence();
        ev.setId(IdGenerator.newId());
        ev.setCapturedAt(now);
        ev.setProjectId(projectId);
        ev.setClaimId(clId);
        ev.setSourceId(srcId);
        ev.setSummary(resolvedClaimText + " (" + formattedRate + "% conversion rate).");
        ev.setStatus(resolvedStatus);
        ev.setStrength("strong");
        ev.setDimension(resolvedDimension);
        ev.setEvidenceKind("observed_behavior");
        ev.setProvenance("real_observed");
        Evidence savedEv = evidenceRepository.save(ev);
        String evId = savedEv != null && savedEv.getId() != null ? savedEv.getId() : ev.getId();

        String targetHypId = page.getHypothesisId();
        if (targetHypId == null || targetHypId.isBlank()) {
            targetHypId = hypothesisRepository.findCurrentByProjectId(projectId).map(Hypothesis::getId).orElse(null);
        }
        if (targetHypId != null && !targetHypId.isBlank() && linkRepository != null
                && !linkRepository.existsByHypothesisIdAndEvidenceId(targetHypId, evId)) {
            HypothesisEvidenceLink link = new HypothesisEvidenceLink();
            link.setHypothesisId(targetHypId);
            link.setEvidenceId(evId);
            link.setRelationship("contradictory".equals(resolvedStatus) ? "contradicts" : "supports");
            linkRepository.save(link);
        }

        addTimelineEvent(projectId, "Landing page validation completed",
                "Recorded result: " + metrics.signups() + "/" + metrics.visitors() + " signups (" + formattedRate
                        + "% conversion). Evidence status set to " + resolvedStatus + ".", "experiment");
        evaluateAndApplyVerdict(project);
        maybeGeneratePivotBranches(project, "landing_page_metrics", null);
        recordAudit(userId, projectId, "LANDING_METRICS_RECORDED");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto createMarketingIteration(String userId, String projectId, CreateMarketingIterationReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req == null || req.headline() == null || req.headline().isBlank()
                || req.newHypothesis() == null || req.newHypothesis().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Headline and new hypothesis are required");
        }

        MarketingIteration iteration = new MarketingIteration();
        iteration.setProjectId(projectId);
        iteration.setHeadline(req.headline().trim());
        iteration.setNewHypothesis(req.newHypothesis().trim());
        iteration.setPreviousMessage(optionalText(req.previousMessage()));
        iteration.setNewPositioning(optionalText(req.newPositioning()));
        iteration.setValueProposition(optionalText(req.valueProposition()));
        iteration.setCta(optionalText(req.cta()));
        iteration.setChannel(optionalText(req.channel()));
        iteration.setExpectedEffect(optionalText(req.expectedEffect()));

        if (!Boolean.FALSE.equals(req.createExperiment())) {
            Experiment experiment = new Experiment();
            experiment.setProjectId(projectId);
            experiment.setType("content");
            experiment.setStatus("draft");
            experiment.setHypothesis(iteration.getNewHypothesis());
            experiment.setMethod("Test positioning on " + (iteration.getChannel() == null ? "a channel to be selected" : iteration.getChannel())
                    + " with headline: \"" + iteration.getHeadline() + "\"");
            experiment.setAudience(project.getTargetCustomer());
            experiment.setExpectedOutcome(iteration.getExpectedEffect() == null ? "Define a measurable expected effect before starting." : iteration.getExpectedEffect());
            Experiment savedExperiment = experimentRepository.save(experiment);
            iteration.setExperimentId(savedExperiment.getId());
        }

        marketingIterationRepository.save(iteration);
        addTimelineEvent(projectId, "Positioning test drafted", "Created a positioning iteration for " + iteration.getHeadline() + ".", "experiment");
        recordAudit(userId, projectId, "MARKETING_ITERATION_CREATED");
        return toDto(projectRepository.save(project));
    }

    @Transactional(readOnly = true)
    public PublicValidationPageDto getPublicPageBySlug(String slug) {
        LandingPage page = landingPageRepository.findBySlug(slug)
                .orElse(null);
        if (page == null || !isPubliclyPublished(page)) return null;

        Project project = projectRepository.findById(page.getProjectId()).orElse(null);
        if (project == null) return null;

        String resolvedAudience = resolveAudience(project);
        return new PublicValidationPageDto(
                toLandingPageDto(page, resolvedAudience),
                project.getName(),
                resolvedAudience,
                project.getBusinessCategory(),
                project.isSynthetic()
        );
    }

    @Transactional
    public void recordPublicPageView(String slug) {
        LandingPage p = publicPageForUpdateOrThrow(slug);
        p.setVisitorCount(p.getVisitorCount() + 1);
        landingPageRepository.save(p);
        syncLandingPageOutcomeToExperiments(p);
    }

    @Transactional
    public void recordPublicCtaSubmission(String slug, String email, String name, String action, String notes) {
        LandingPage p = publicPageForUpdateOrThrow(slug);
        String normalizedEmail = PublicCtaEmail.normalize(email);
            p.setCtaClickCount(p.getCtaClickCount() + 1);
            if (normalizedEmail != null) {
                p.setSignupCount(p.getSignupCount() + 1);
            }
            landingPageRepository.save(p);
            syncLandingPageOutcomeToExperiments(p);

            PublicCtaSubmission sub = new PublicCtaSubmission();
            sub.setPageId(p.getId());
            sub.setEmail(normalizedEmail);
            sub.setName(name);
            sub.setAction(action);
            sub.setNotes(notes);
            ctaSubmissionRepository.save(sub);

            projectRepository.findByIdForUpdate(p.getProjectId())
                    .or(() -> projectRepository.findById(p.getProjectId()))
                    .ifPresent(project -> {
                addTimelineEvent(project.getId(), "Public conversion",
                        "Visitor converted on /v/" + slug + "; contact details are stored separately.", "experiment");

                if (normalizedEmail != null) {
                    String sourceUrl = "/v/" + slug;
                    Source existingSrc = sourceRepository.findByProjectIdAndUrl(project.getId(), sourceUrl).orElse(null);
                    String srcId;
                    if (existingSrc != null && existingSrc.getId() != null) {
                        srcId = existingSrc.getId();
                    } else {
                        Source src = new Source();
                        src.setId(dev.anlyzr.common.IdGenerator.newId());
                        src.setProjectId(project.getId());
                        src.setTitle("Landing Page Conversion: " + p.getHeadline());
                        src.setType("analytics_event");
                        src.setPublisher("Public Landing Page (" + sourceUrl + ")");
                        src.setStatus("user_supplied");
                        src.setNote("Unverified public form submission via '" + action + "'; contact details are stored separately.");
                        src.setUrl(sourceUrl);
                        Source savedSrc = sourceRepository.save(src);
                        srcId = savedSrc != null && savedSrc.getId() != null ? savedSrc.getId() : src.getId();
                    }

                    Claim cl = new Claim();
                    cl.setId(dev.anlyzr.common.IdGenerator.newId());
                    cl.setProjectId(project.getId());
                    cl.setText("Unverified visitor submitted a public form on " + p.getHeadline() + " (" + action + ")");
                    cl.setAssumptionType("demand");
                    cl.setConfidence(0);
                    cl.setStatus("user_supplied");
                    Claim savedCl = claimRepository.save(cl);
                    String clId = savedCl != null && savedCl.getId() != null ? savedCl.getId() : cl.getId();

                    Evidence ev = new Evidence();
                    ev.setId(dev.anlyzr.common.IdGenerator.newId());
                    ev.setProjectId(project.getId());
                    ev.setClaimId(clId);
                    ev.setSourceId(srcId);
                    ev.setDimension("demand");
                    ev.setStatus("user_supplied");
                    ev.setEvidenceKind("assumption");
                    ev.setStrength("weak");
                    ev.setSummary("Unverified visitor submitted '" + p.getCta() + "' on the published landing page.");
                    evidenceRepository.save(ev);
                }

                evaluateAndApplyVerdict(project);
                maybeGeneratePivotBranches(project, "landing_page_conversion", null);
                projectRepository.save(project);
            });
        recordAudit(null, p.getProjectId(), "PUBLIC_CONVERSION_RECORDED");
    }

    private LandingPage publicPageForUpdateOrThrow(String slug) {
        return landingPageRepository.findBySlugForUpdate(slug)
                .or(() -> landingPageRepository.findBySlug(slug))
                .filter(ProjectService::isPubliclyPublished)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Validation page not found"));
    }

    private LandingPage publicPageOrThrow(String slug) {
        return landingPageRepository.findBySlug(slug)
                .filter(ProjectService::isPubliclyPublished)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Validation page not found"));
    }

    private static boolean isPubliclyPublished(LandingPage page) {
        return "published".equals(page.getState()) || "published_mock".equals(page.getState());
    }

    // ==========================================
    // ICP & CATEGORY
    // ==========================================

    public BusinessProjectDto updateValidationCategory(String userId, String projectId, String category) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        project.setBusinessCategory(category);
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "VALIDATION_CATEGORY_CHANGED");
        return toDto(projectRepository.save(project));
    }

    @Transactional
    public BusinessProjectDto updateIcp(String userId, String projectId, IcpProfileDto updates) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (updates == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "ICP updates are required");
        if (updates.industries() != null) project.setIcpIndustries(cleanIcpList(updates.industries()));
        if (updates.companySize() != null) project.setIcpCompanySize(optionalText(updates.companySize()));
        if (updates.geography() != null) project.setIcpGeography(optionalText(updates.geography()));
        if (updates.revenueRange() != null) project.setIcpRevenueRange(optionalText(updates.revenueRange()));
        if (updates.technologySignals() != null) project.setIcpTechnologySignals(cleanIcpList(updates.technologySignals()));
        if (updates.triggerSignals() != null) project.setIcpTriggerSignals(cleanIcpList(updates.triggerSignals()));
        if (updates.likelyPain() != null) project.setIcpLikelyPain(optionalText(updates.likelyPain()));
        if (updates.buyerRole() != null) project.setIcpBuyerRole(optionalText(updates.buyerRole()));

        String resolvedAudience = formatIcpAudience(resolveIcpProfile(project));
        if (isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())
                || !isGenericOrBlankAudience(updates.buyerRole())
                || updates.industries() != null) {
            project.setTargetCustomer(resolvedAudience);
        }

        for (Hypothesis h : safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId))) {
            if (isGenericOrBlankAudience(h.getTargetCustomer(), project.getGeography())) {
                h.setTargetCustomer(resolvedAudience);
                hypothesisRepository.save(h);
            }
        }
        for (Experiment exp : safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(projectId))) {
            if (!"complete".equalsIgnoreCase(exp.getStatus())
                    && isGenericOrBlankAudience(exp.getAudience(), project.getGeography())) {
                exp.setAudience(resolvedAudience);
                experimentRepository.save(exp);
            }
        }
        for (LandingPage page : safeList(landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectId))) {
            if (!"archived".equalsIgnoreCase(page.getState())
                    && isGenericOrBlankAudience(page.getAudience(), project.getGeography())) {
                page.setAudience(resolvedAudience);
                landingPageRepository.save(page);
            }
        }

        addTimelineEvent(projectId, "ICP profile updated", "Founder updated target-customer criteria.", "project");
        recordAudit(userId, projectId, "ICP_UPDATED");
        return toDto(projectRepository.save(project));
    }

    private List<String> cleanIcpList(List<String> values) {
        return values.stream().filter(Objects::nonNull).map(String::trim).filter(value -> !value.isBlank())
                .distinct().limit(30).toList();
    }

    public void syncLandingPageOutcomeToExperiments(LandingPage page) {
        if (page == null || page.getProjectId() == null) return;
        List<Experiment> projectExperiments = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(page.getProjectId()));
        if (projectExperiments.isEmpty()) return;

        String slugPart = page.getSlug() != null && !page.getSlug().isBlank() ? " on /v/" + page.getSlug() : "";
        String observedOutcome = String.format("%d visitors, %d signups (%d CTA clicks)%s",
                page.getVisitorCount(), page.getSignupCount(), page.getCtaClickCount(), slugPart);

        for (Experiment exp : projectExperiments) {
            if (!"landing_page".equalsIgnoreCase(exp.getType())) continue;
            if ("complete".equalsIgnoreCase(exp.getStatus())) continue;
            if (page.getHypothesisId() != null && exp.getHypothesisId() != null
                    && !page.getHypothesisId().equals(exp.getHypothesisId())) {
                continue;
            }
            exp.setActualOutcome(observedOutcome);
            exp.setObservedSampleSize(page.getVisitorCount());
            if ("percent".equalsIgnoreCase(exp.getMetricUnit()) && page.getVisitorCount() > 0) {
                exp.setActualValue(BigDecimal.valueOf(page.getSignupCount() * 100.0 / page.getVisitorCount())
                        .setScale(2, RoundingMode.HALF_UP));
            } else {
                exp.setActualValue(BigDecimal.valueOf(page.getSignupCount()));
            }
            experimentRepository.save(exp);
        }
    }

    private void autoPopulateIcp(Project project, boolean allowBedrock) {
        if (project == null) return;
        IcpProfileDto extracted = (allowBedrock && needsIcpAutoPopulate(project)) ? extractIcpWithBedrock(project) : null;
        autoPopulateIcpWithExtracted(project, extracted);
    }

    private void autoPopulateIcpWithExtracted(Project project, IcpProfileDto extracted) {
        if (project == null) return;
        if (needsIcpAutoPopulate(project)) {
            IcpProfileDto fallback = extractIcpDeterministically(project);

            if (isBlankList(project.getIcpIndustries())) {
                List<String> industries = extracted != null && !isBlankList(extracted.industries())
                        ? extracted.industries() : fallback.industries();
                project.setIcpIndustries(cleanIcpList(industries));
            }
            if (isBlankText(project.getIcpCompanySize())) {
                project.setIcpCompanySize(firstNonBlank(extracted != null ? extracted.companySize() : null, fallback.companySize()));
            }
            if (isBlankText(project.getIcpGeography())) {
                String geo = firstNonBlank(project.getGeography(), extracted != null ? extracted.geography() : null, fallback.geography());
                project.setIcpGeography(geo);
            }
            if (isBlankText(project.getIcpRevenueRange())) {
                project.setIcpRevenueRange(firstNonBlank(extracted != null ? extracted.revenueRange() : null, fallback.revenueRange()));
            }
            if (isBlankList(project.getIcpTechnologySignals())) {
                List<String> tech = extracted != null && !isBlankList(extracted.technologySignals())
                        ? extracted.technologySignals() : fallback.technologySignals();
                project.setIcpTechnologySignals(cleanIcpList(tech));
            }
            if (isBlankList(project.getIcpTriggerSignals())) {
                List<String> triggers = extracted != null && !isBlankList(extracted.triggerSignals())
                        ? extracted.triggerSignals() : fallback.triggerSignals();
                project.setIcpTriggerSignals(cleanIcpList(triggers));
            }
            if (isBlankText(project.getIcpLikelyPain())) {
                project.setIcpLikelyPain(firstNonBlank(extracted != null ? extracted.likelyPain() : null, fallback.likelyPain()));
            }
            if (isGenericOrBlankAudience(project.getIcpBuyerRole(), project.getGeography())) {
                String role = !isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())
                        ? project.getTargetCustomer().trim()
                        : firstNonBlank(extracted != null && !isGenericOrBlankAudience(extracted.buyerRole(), project.getGeography()) ? extracted.buyerRole() : null, fallback.buyerRole());
                project.setIcpBuyerRole(role);
            }
        }
        if (isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())) {
            project.setTargetCustomer(formatIcpAudience(resolveIcpProfile(project)));
        }
    }

    private IcpProfileDto resolveIcpProfile(Project p) {
        boolean needsFallback = needsIcpAutoPopulate(p);
        IcpProfileDto fallback = needsFallback ? extractIcpDeterministically(p) : null;

        List<String> industries = !isBlankList(p.getIcpIndustries())
                ? p.getIcpIndustries()
                : (fallback != null ? fallback.industries() : List.of());
        String companySize = !isBlankText(p.getIcpCompanySize())
                ? p.getIcpCompanySize()
                : (fallback != null ? fallback.companySize() : "");
        String geo = !isBlankText(p.getIcpGeography())
                ? p.getIcpGeography()
                : (!isBlankText(p.getGeography()) ? p.getGeography() : (fallback != null ? fallback.geography() : ""));
        String revenueRange = !isBlankText(p.getIcpRevenueRange())
                ? p.getIcpRevenueRange()
                : (fallback != null ? fallback.revenueRange() : "");
        List<String> techSignals = !isBlankList(p.getIcpTechnologySignals())
                ? p.getIcpTechnologySignals()
                : (fallback != null ? fallback.technologySignals() : List.of());
        List<String> triggerSignals = !isBlankList(p.getIcpTriggerSignals())
                ? p.getIcpTriggerSignals()
                : (fallback != null ? fallback.triggerSignals() : List.of());
        String likelyPain = !isBlankText(p.getIcpLikelyPain())
                ? p.getIcpLikelyPain()
                : (fallback != null ? fallback.likelyPain() : "");
        String buyerRole;
        if (!isGenericOrBlankAudience(p.getIcpBuyerRole(), p.getGeography())) {
            buyerRole = p.getIcpBuyerRole();
        } else if (!isGenericOrBlankAudience(p.getTargetCustomer(), p.getGeography())) {
            buyerRole = p.getTargetCustomer().trim();
        } else {
            buyerRole = fallback != null ? fallback.buyerRole() : "Operations & Product Lead";
        }

        return new IcpProfileDto(industries, companySize, geo, revenueRange, techSignals, triggerSignals, likelyPain, buyerRole);
    }

    private boolean needsIcpAutoPopulate(Project p) {
        return isBlankText(p.getIcpCompanySize())
                || (isBlankText(p.getIcpGeography()) && isBlankText(p.getGeography()))
                || isBlankText(p.getIcpRevenueRange())
                || isBlankText(p.getIcpLikelyPain())
                || isGenericOrBlankBuyerRole(p.getIcpBuyerRole())
                || isBlankList(p.getIcpIndustries());
    }

    private IcpProfileDto extractIcpWithBedrock(Project project) {
        BedrockRuntimeClient client = resolveBedrockClient();
        if (client == null) return null;
        String attemptId = null;
        boolean accounted = false;
        try {
            String idea = firstNonBlank(project.getOriginalIdea(), project.getSubjectDescription(), project.getName(), "New business idea");
            String rawTarget = project.getTargetCustomer();
            String targetLine = isGenericOrBlankAudience(rawTarget, project.getGeography())
                    ? ""
                    : "\nTarget customer: " + rawTarget.trim();
            String prompt = "Extract a structured B2B/B2C Ideal Customer Profile (ICP) as strict JSON with keys: "
                    + "industries (array of 1-3 short strings), companySize (string), geography (string), "
                    + "revenueRange (string), technologySignals (array of 1-3 short strings), "
                    + "triggerSignals (array of 1-3 short strings), likelyPain (concise 1-sentence string), "
                    + "buyerRole (specific job title or buyer persona, never 'Target audience').\n"
                    + "Idea: " + idea + targetLine
                    + (isBlankText(project.getGeography()) ? "" : "\nGeography hint: " + project.getGeography());

            if (aiCallBudgetService != null) {
                attemptId = aiCallBudgetService.begin("bedrock-icp", icpBedrockModel, prompt.length(), 512, 0);
            }

            ConverseRequest request = ConverseRequest.builder()
                    .modelId(icpBedrockModel)
                    .system(SystemContentBlock.builder()
                            .text("Return valid JSON only matching the requested keys without markdown fences or prose.")
                            .build())
                    .messages(Message.builder()
                            .role(ConversationRole.USER)
                            .content(ContentBlock.fromText(prompt))
                            .build())
                    .inferenceConfig(InferenceConfiguration.builder()
                            .maxTokens(512)
                            .temperature(0.2f)
                            .build())
                    .build();

            ConverseResponse response = client.converse(request);
            if (response == null || response.output() == null || response.output().message() == null) {
                return null;
            }
            if (aiCallBudgetService != null && attemptId != null) {
                var usage = response.usage();
                boolean hasUsage = usage != null && usage.inputTokens() != null && usage.outputTokens() != null;
                long inTokens = hasUsage ? usage.inputTokens() : 0L;
                long outTokens = hasUsage ? usage.outputTokens() : 0L;
                aiCallBudgetService.complete(attemptId, inTokens, outTokens, 0, hasUsage);
                accounted = true;
            }
            StringBuilder sb = new StringBuilder();
            for (ContentBlock block : response.output().message().content()) {
                if (block.text() != null) sb.append(block.text());
            }
            String raw = sb.toString().trim();
            if (raw.startsWith("```")) {
                raw = raw.replaceAll("^```(?:json)?\\s*", "").replaceAll("\\s*```$", "").trim();
            }
            if (raw.isBlank()) return null;
            JsonNode node = replyJson.readTree(raw);
            return new IcpProfileDto(
                    readJsonStringList(node.get("industries")),
                    readJsonText(node, "companySize"),
                    readJsonText(node, "geography"),
                    readJsonText(node, "revenueRange"),
                    readJsonStringList(node.get("technologySignals")),
                    readJsonStringList(node.get("triggerSignals")),
                    readJsonText(node, "likelyPain"),
                    readJsonText(node, "buyerRole")
            );
        } catch (Exception ex) {
            log.warn("Bedrock ICP extraction unavailable or failed, falling back to deterministic extraction: {}", ex.getMessage());
            if (metrics != null) metrics.recordAiProviderFailure();
            return null;
        } finally {
            if (!accounted && aiCallBudgetService != null && attemptId != null) {
                aiCallBudgetService.fail(attemptId);
            }
        }
    }

    @jakarta.annotation.PostConstruct
    public void validateBedrockIcpConfiguration() {
        if ("bedrock".equalsIgnoreCase(boardProvider)) {
            dev.anlyzr.controlplane.BedrockBoardTaskProvider.validateInferenceProfileRegion(
                    icpBedrockRegion,
                    icpBedrockModel == null ? List.of() : List.of(icpBedrockModel)
            );
        }
    }

    @jakarta.annotation.PreDestroy
    public void closeBedrockClient() {
        if (ownsBedrockClient && bedrockClient != null) {
            bedrockClient.close();
        }
    }

    private BedrockRuntimeClient resolveBedrockClient() {
        if (!"bedrock".equalsIgnoreCase(boardProvider)) {
            if (bedrockClient == null) return null;
        } else {
            dev.anlyzr.controlplane.BedrockBoardTaskProvider.validateInferenceProfileRegion(
                    icpBedrockRegion,
                    icpBedrockModel == null ? List.of() : List.of(icpBedrockModel)
            );
        }
        if (bedrockClient != null) return bedrockClient;
        try {
            bedrockClient = BedrockRuntimeClient.builder()
                    .region(Region.of(icpBedrockRegion))
                    .credentialsProvider(DefaultCredentialsProvider.create())
                    .overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(15))
                            .retryPolicy(RetryPolicy.builder(software.amazon.awssdk.core.retry.RetryMode.ADAPTIVE).numRetries(2).build()))
                    .build();
            ownsBedrockClient = true;
            return bedrockClient;
        } catch (Exception ex) {
            log.warn("Unable to initialize BedrockRuntimeClient for ICP extraction: {}", ex.getMessage());
            return null;
        }
    }

    private IcpProfileDto extractIcpDeterministically(Project project) {
        String idea = firstNonBlank(project.getOriginalIdea(), project.getSubjectDescription(), project.getName(), "");
        String target = firstNonBlank(project.getTargetCustomer(), "");
        String combined = (idea + " " + target).toLowerCase(Locale.ROOT);

        String companySize = inferCompanySize(combined);
        String revenueRange = inferRevenueRange(companySize);
        String geo = firstNonBlank(project.getIcpGeography(), project.getGeography(), inferGeography(combined));
        List<String> industries = inferIndustries(combined, project.getBusinessCategory());
        List<String> techSignals = inferTechnologySignals(combined);
        List<String> triggerSignals = inferTriggerSignals(combined);
        String buyerRole = inferBuyerRole(target, combined);
        String likelyPain = inferLikelyPain(idea, buyerRole);

        return new IcpProfileDto(industries, companySize, geo, revenueRange, techSignals, triggerSignals, likelyPain, buyerRole);
    }

    private String inferCompanySize(String text) {
        if (containsAny(text, "enterprise", "fortune 500", "global", "hospital", "bank", "corporate")) {
            return "500+ employees";
        }
        if (containsAny(text, "mid-market", "series b", "series c", "scaling", "multi-site")) {
            return "50-500 employees";
        }
        if (containsAny(text, "smb", "small business", "startup", "founder", "solo", "freelance", "agency", "clinic", "restaurant", "local")) {
            return "1-50 employees";
        }
        return "10-200 employees";
    }

    private String inferRevenueRange(String companySize) {
        if ("500+ employees".equals(companySize)) return "$50M+ ARR";
        if ("50-500 employees".equals(companySize)) return "$5M - $50M ARR";
        if ("1-50 employees".equals(companySize)) return "$100K - $5M ARR";
        return "$1M - $25M ARR";
    }

    private String inferGeography(String text) {
        if (containsAny(text, "europe", "eu ", "gdpr", "dach", "germany", "france")) return "Europe";
        if (containsAny(text, "uk", "united kingdom", "london", "britain")) return "United Kingdom";
        if (containsAny(text, "apac", "singapore", "australia", "japan")) return "APAC";
        if (containsAny(text, "latam", "brazil", "mexico")) return "LATAM";
        if (containsAny(text, "us ", "usa", "united states", "north america", "canada")) return "North America";
        return "North America & Europe";
    }

    private List<String> inferIndustries(String text, String category) {
        List<String> result = new ArrayList<>();
        if (containsAny(text, "fintech", "finance", "accounting", "billing", "invoice", "payment", "tax")) result.add("FinTech & Financial Services");
        if (containsAny(text, "health", "clinic", "medical", "patient", "hipaa", "pharma")) result.add("Healthcare");
        if (containsAny(text, "ecommerce", "e-commerce", "shopify", "retail", "store", "merchandise")) result.add("E-commerce & Retail");
        if (containsAny(text, "developer", "devops", "api", "sdk", "github", "cloud", "engineering", "ai", "ml")) result.add("Software & Developer Tools");
        if (containsAny(text, "marketing", "agency", "seo", "content", "ads", "crm", "sales")) result.add("Marketing & B2B Services");
        if (containsAny(text, "logistics", "supply chain", "warehouse", "fleet", "shipping")) result.add("Logistics & Supply Chain");
        if (result.isEmpty()) {
            result.add("smb_local".equalsIgnoreCase(category) ? "Local & Service Businesses" : "B2B SaaS");
        }
        return result.stream().distinct().limit(3).toList();
    }

    private List<String> inferTechnologySignals(String text) {
        List<String> signals = new ArrayList<>();
        if (containsAny(text, "api", "webhook", "cloud", "aws", "saas", "developer")) signals.add("Cloud-native & API-first stack");
        if (containsAny(text, "crm", "hubspot", "salesforce", "outreach", "email")) signals.add("CRM & outbound automation");
        if (containsAny(text, "shopify", "stripe", "checkout", "billing")) signals.add("Modern commerce & billing stack");
        if (signals.isEmpty()) signals.add("Modern SaaS & cloud productivity stack");
        return signals.stream().distinct().limit(3).toList();
    }

    private List<String> inferTriggerSignals(String text) {
        List<String> triggers = new ArrayList<>();
        if (containsAny(text, "compliance", "audit", "security", "gdpr", "hipaa", "soc2")) triggers.add("Upcoming compliance or security audit");
        if (containsAny(text, "hiring", "scaling", "growth", "onboarding", "team")) triggers.add("Team growth or workflow bottlenecks");
        if (containsAny(text, "cost", "manual", "spreadsheet", "time", "automate")) triggers.add("Manual process overhead driving tool replacement");
        if (triggers.isEmpty()) triggers.add("Evaluating new solutions to reduce manual overhead");
        return triggers.stream().distinct().limit(3).toList();
    }

    private String inferBuyerRole(String targetCustomer, String text) {
        if (!isGenericOrBlankBuyerRole(targetCustomer)) {
            return targetCustomer.trim();
        }
        if (containsAny(text, "cto", "engineering", "developer", "devops")) return "VP of Engineering / CTO";
        if (containsAny(text, "cfo", "finance", "accounting", "billing")) return "Head of Finance / CFO";
        if (containsAny(text, "marketing", "growth", "seo", "demand")) return "Head of Growth / Marketing";
        if (containsAny(text, "sales", "revenue", "sdr", "outbound")) return "Head of Sales / RevOps";
        if (containsAny(text, "clinic", "medical", "practice", "hospital")) return "Practice Manager / Clinical Director";
        if (containsAny(text, "founder", "startup", "ceo", "smb", "small business")) return "Founder / Managing Director";
        return "Operations & Product Lead";
    }

    private String inferLikelyPain(String idea, String buyerRole) {
        String cleanIdea = idea == null ? "" : idea.trim().replaceAll("\\s+", " ");
        if (cleanIdea.length() > 140) cleanIdea = cleanIdea.substring(0, 137) + "...";
        if (!cleanIdea.isBlank()) {
            return buyerRole + " struggles with manual, fragmented workflows around " + cleanIdea;
        }
        return buyerRole + " faces high manual overhead and slow turnaround in existing workflows";
    }

    private boolean containsAny(String haystack, String... needles) {
        for (String needle : needles) {
            if (haystack.contains(needle)) return true;
        }
        return false;
    }

    private boolean isBlankText(String value) {
        return value == null || value.isBlank();
    }

    private boolean isBlankList(List<String> values) {
        return values == null || values.isEmpty() || values.stream().allMatch(this::isBlankText);
    }

    private static final Set<String> GENERIC_AUDIENCE_LABELS = Set.of(
            "target audience",
            "target customers",
            "target customer",
            "current customers",
            "current customer",
            "target buyers",
            "target buyer",
            "primary decision maker",
            "decision maker",
            "audience",
            "customers"
    );

    public static boolean isGenericOrBlankAudience(String value) {
        return isGenericOrBlankAudience(value, null);
    }

    public static boolean isGenericOrBlankAudience(String value, String geography) {
        if (value == null || value.isBlank()) return true;
        String norm = value.trim().toLowerCase(Locale.ROOT);
        if (GENERIC_AUDIENCE_LABELS.contains(norm)) return true;
        String geoNorm = geography == null ? null : geography.trim().toLowerCase(Locale.ROOT);
        if (geoNorm != null && !geoNorm.isBlank() && norm.equals(geoNorm)) return true;
        if (value.contains("·") || value.contains("|")) {
            String[] parts = value.split("[·|]");
            boolean hasAnyNonBlank = false;
            boolean hasGenericPart = false;
            boolean allGenericOrGeo = true;
            for (String part : parts) {
                String partNorm = part.trim().toLowerCase(Locale.ROOT);
                if (partNorm.isBlank()) continue;
                hasAnyNonBlank = true;
                boolean partGeneric = GENERIC_AUDIENCE_LABELS.contains(partNorm);
                boolean partGeo = geoNorm != null && !geoNorm.isBlank() && partNorm.equals(geoNorm);
                if (partGeneric) hasGenericPart = true;
                if (!partGeneric && !partGeo) {
                    allGenericOrGeo = false;
                }
            }
            if (!hasAnyNonBlank || hasGenericPart || allGenericOrGeo) {
                return true;
            }
        }
        return false;
    }

    public static String formatIcpAudience(IcpProfileDto icp) {
        if (icp == null) return "Operations & Product Lead";
        String role = !isGenericOrBlankAudience(icp.buyerRole(), icp.geography())
                ? icp.buyerRole().trim()
                : "Operations & Product Lead";
        String primaryIndustry = icp.industries() == null ? null : icp.industries().stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(s -> !s.isBlank() && !"general".equalsIgnoreCase(s))
                .findFirst()
                .orElse(null);
        if (primaryIndustry != null && !role.toLowerCase(Locale.ROOT).contains(primaryIndustry.toLowerCase(Locale.ROOT))) {
            return role + " in " + primaryIndustry;
        }
        return role;
    }

    private String resolveAudience(Project project) {
        if (project == null) return "Operations & Product Lead";
        if (!isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())) {
            return project.getTargetCustomer().trim();
        }
        return formatIcpAudience(resolveIcpProfile(project));
    }

    public static String resolveAudienceFromProject(Project project) {
        if (project == null) return "Operations & Product Lead";
        if (!isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())) {
            return project.getTargetCustomer().trim();
        }
        if (!isGenericOrBlankAudience(project.getIcpBuyerRole(), project.getGeography())) {
            String primaryIndustry = project.getIcpIndustries() == null ? null : project.getIcpIndustries().stream()
                    .filter(Objects::nonNull)
                    .map(String::trim)
                    .filter(s -> !s.isBlank() && !"general".equalsIgnoreCase(s))
                    .findFirst()
                    .orElse(null);
            String role = project.getIcpBuyerRole().trim();
            if (primaryIndustry != null && !role.toLowerCase(Locale.ROOT).contains(primaryIndustry.toLowerCase(Locale.ROOT))) {
                return role + " in " + primaryIndustry;
            }
            return role;
        }
        return "Operations & Product Lead";
    }

    private boolean isGenericOrBlankBuyerRole(String value) {
        return isGenericOrBlankAudience(value);
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }

    private String readJsonText(JsonNode node, String field) {
        if (node == null || !node.has(field) || node.get(field).isNull()) return null;
        String text = node.get(field).asText();
        return text == null || text.isBlank() ? null : text.trim();
    }

    private List<String> readJsonStringList(JsonNode node) {
        if (node == null || !node.isArray()) return List.of();
        List<String> items = new ArrayList<>();
        for (JsonNode item : node) {
            if (item != null && !item.isNull()) {
                String text = item.asText();
                if (text != null && !text.isBlank()) items.add(text.trim());
            }
        }
        return cleanIcpList(items);
    }

    // ==========================================
    // METRICS & MARKETING ITERATIONS
    // ==========================================

    public BusinessProjectDto recordMetric(String userId, String projectId, RecordMetricReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        BusinessMetric m = metricRepository.findByProjectIdAndLabel(projectId, req.label())
                .orElseGet(() -> {
                    BusinessMetric newM = new BusinessMetric();
                    newM.setProjectId(projectId);
                    newM.setLabel(req.label());
                    return newM;
                });
        m.setValue(req.value());
        m.setState(req.state() != null ? req.state() : "healthy");
        metricRepository.save(m);

        recordAudit(userId, projectId, "METRIC_RECORDED");
        return toDto(project);
    }

    public BusinessProjectDto deleteMetric(String userId, String projectId, String label) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        metricRepository.deleteByProjectIdAndLabel(projectId, label);
        recordAudit(userId, projectId, "METRIC_DELETED");
        return toDto(project);
    }

    // ==========================================
    // VERDICT ENGINE
    // ==========================================

    private void createRecommendedValidationExperiment(Project project, Hypothesis hypothesis) {
        Experiment exp = new Experiment();
        exp.setProjectId(project.getId());
        exp.setHypothesisId(hypothesis.getId());
        exp.setType("pilot");
        exp.setStatus("recommended");
        exp.setHypothesis(hypothesis.getStatement());
        String audience = resolveAudience(project);
        exp.setMethod("Ask 10 " + audience + " for a concrete pilot commitment before building.");
        exp.setAudience(audience);
        exp.setExpectedOutcome("At least 3 of 10 buyers commit to a pilot; 0 commitments is a failure signal.");
        exp.setTargetMetricLabel("Pilot commitments");
        exp.setTargetMetricValue("3 of 10");
        setDecisionRule(exp, BigDecimal.valueOf(3), BigDecimal.ZERO, 10, "count");
        experimentRepository.save(exp);
    }

    private void setDecisionRule(Experiment exp, BigDecimal success, BigDecimal failure, Integer sample, String unit) {
        if (success == null && failure == null && sample == null) return; // legacy experiments remain readable
        if (success == null || failure == null || sample == null || success.compareTo(failure) <= 0 ||
                success.signum() < 0 || failure.signum() < 0 || sample <= 0 ||
                (unit != null && !Set.of("count", "percent").contains(unit))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A test needs valid success, failure, and minimum sample thresholds");
        }
        exp.setSuccessThreshold(success);
        exp.setFailureThreshold(failure);
        exp.setMinimumSampleSize(sample);
        exp.setMetricUnit(unit != null ? unit : "count");
    }

    private String resolveResultOutcome(Experiment exp, RecordExperimentReq payload) {
        if (exp.getSuccessThreshold() == null || exp.getFailureThreshold() == null ||
                exp.getMinimumSampleSize() == null || exp.getActualValue() == null ||
                exp.getObservedSampleSize() == null || exp.getObservedSampleSize() < exp.getMinimumSampleSize()) {
            return "inconclusive";
        }
        if (exp.getActualValue().compareTo(exp.getSuccessThreshold()) >= 0) return "success";
        if (exp.getActualValue().compareTo(exp.getFailureThreshold()) <= 0) return "failure";
        return "inconclusive";
    }

    private String normalizeEvidenceKind(String kind) {
        return kind != null && Set.of("assumption", "external_research", "customer_statement", "observed_behavior", "committed_value").contains(kind)
                ? kind : "customer_statement";
    }

    private String evidenceStatusFor(Experiment exp) {
        return "failure".equals(exp.getResultOutcome()) ? "contradictory" : "user_supplied";
    }

    private String normalizeManualEvidenceStatus(String status) {
        return "contradictory".equals(status) ? "contradictory" : "user_supplied";
    }

    private void linkExperimentEvidence(Experiment exp, String evidenceId) {
        if (exp.getHypothesisId() == null || exp.getHypothesisId().isBlank()) return;
        HypothesisEvidenceLink link = new HypothesisEvidenceLink();
        link.setHypothesisId(exp.getHypothesisId());
        link.setEvidenceId(evidenceId);
        link.setRelationship("failure".equals(exp.getResultOutcome()) ? "contradicts" : "supports");
        linkRepository.save(link);
    }

    private String decisionFor(Experiment exp, RecordExperimentReq payload) {
        if ("failure".equals(exp.getResultOutcome())) return "pivot";
        if ("success".equals(exp.getResultOutcome()) &&
                Set.of("observed_behavior", "committed_value").contains(exp.getEvidenceKind()) &&
                payload.sourceUrl() != null && !payload.sourceUrl().isBlank()) return "build";
        return "test_demand";
    }

    private String reasonFor(Experiment exp, RecordExperimentReq payload) {
        if (exp.getSuccessThreshold() == null) return "No predeclared measurement rule exists for this legacy test; test more before deciding.";
        String measurement = exp.getActualValue() == null ? "No numeric result" :
                exp.getActualValue().stripTrailingZeros().toPlainString() + " " + exp.getTargetMetricLabel();
        String sample = exp.getObservedSampleSize() == null ? "unknown sample" :
                exp.getObservedSampleSize() + " observed prospects";
        return measurement + " from " + sample + "; predeclared success >= " + exp.getSuccessThreshold().stripTrailingZeros().toPlainString() +
                ", failure <= " + exp.getFailureThreshold().stripTrailingZeros().toPlainString() +
                ", minimum sample " + exp.getMinimumSampleSize() + ". Outcome: " + exp.getResultOutcome() +
                ". Evidence: " + exp.getEvidenceKind() +
                (payload.sourceUrl() == null || payload.sourceUrl().isBlank() ? " (no source link attached)." : " (source linked).") +
                " Decision: " + exp.getDecision() + ".";
    }

    public void evaluateAndApplyVerdict(Project project) {
        List<Evidence> evidenceList = safeList(evidenceRepository.findByProjectId(project.getId()));
        List<Experiment> expList = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()));
        Hypothesis riskiest = hypothesisRepository.findCurrentByProjectId(project.getId()).orElse(null);
        Experiment result = expList.stream().filter(ex -> "complete".equals(ex.getStatus()) && ex.getDecision() != null &&
                riskiest != null && riskiest.getId().equals(ex.getHypothesisId())).findFirst().orElse(null);
        Experiment next = expList.stream().filter(ex -> riskiest != null && riskiest.getId().equals(ex.getHypothesisId()) &&
                Set.of("recommended", "draft", "running", "needs_review").contains(ex.getStatus())).findFirst().orElse(null);
        long publicSources = evidenceList.stream().filter(e -> "external_research".equals(e.getEvidenceKind()) ||
                Set.of("retrieved", "inferred", "synthetic").contains(e.getStatus())).count();
        project.setConfidence(result == null ? 20 : "build".equals(result.getDecision()) ? 75 :
                "failure".equals(result.getResultOutcome()) ? 20 : 40);
        project.setHealth(result == null ? "unknown" : "build".equals(result.getDecision()) ? "strong" :
                "failure".equals(result.getResultOutcome()) ? "weak" : "promising");
        String recDecision = result != null ? result.getDecision() : "test_demand";
        project.setRecommendedDecision(recDecision);
        project.setVerdictReason(result != null ? result.getRationale() :
                "This is an untested assumption. Run the smallest buyer commitment test before deciding to build.");
        project.setStrongestSupport(result != null && "success".equals(result.getResultOutcome()) ? result.getRationale() :
                "No measured buyer commitment supports this hypothesis yet.");
        project.setStrongestContradiction(result != null && "failure".equals(result.getResultOutcome()) ? result.getRationale() :
                "No measured contradiction recorded for the current hypothesis.");
        project.setBiggestUnknown(riskiest != null ? riskiest.getUnresolvedQuestion() : "Select the riskiest hypothesis.");
        project.setNextRecommendedAction(result != null ?
                ("build".equals(recDecision) ? "Build a narrow MVP for the tested buyer commitment." :
                        "Review the measured result and decide whether to test again, pivot, pause, or stop.") :
                (next != null ? "Run the linked " + next.getType() + " test with its predeclared thresholds." :
                        "Define one small test with success and failure thresholds."));
        if (publicSources > 0 && result == null) {
            project.setStrongestSupport(publicSources + " public or synthetic research item(s) offer context, not observed buyer behavior.");
        }

        if (result == null) {
            List<ReplyInsight> replies = safeList(replyInsightRepository.findByProjectId(project.getId()));
            ReplyInsight concern = replies.stream().filter(r -> Set.of("price_concern", "timing_concern", "objection", "negative", "wrong_person").contains(r.getLabel()))
                    .max(Comparator.comparingInt(ReplyInsight::getCount)).orElse(null);
            if (concern != null) {
                project.setStrongestContradiction(concern.getCount() + " prospect reply(s) raised " + concern.getLabel().replace('_', ' ') + ".");
                project.setNextRecommendedAction(switch (concern.getLabel()) {
                    case "price_concern" -> "Test a smaller offer or different price with the next prospects.";
                    case "wrong_person" -> "Refine the target buyer and retest outreach.";
                    case "timing_concern" -> "Ask when the problem becomes urgent and retest then.";
                    default -> "Review prospect objections and revise the value proposition before the next outreach test.";
                });
            }
            ReplyInsight support = replies.stream().filter(r -> Set.of("interview_accepted", "pilot_interest", "positive").contains(r.getLabel()))
                    .max(Comparator.comparingInt(ReplyInsight::getCount)).orElse(null);
            if (support != null) {
                project.setStrongestSupport(support.getCount() + " prospect reply(s) showed " + support.getLabel().replace('_', ' ') + "; confirm commitment in a measured test.");
                if (concern == null) project.setNextRecommendedAction("Ask interested prospects for a concrete pilot commitment and measure the result.");
            }
        }

        if ("build".equals(project.getUserDecision()) && !"build".equals(recDecision)) {
            project.setDecision(recDecision);
        } else if (project.getUserDecision() != null && !project.getUserDecision().isBlank()) {
            project.setDecision(project.getUserDecision());
        } else {
            project.setDecision(recDecision);
        }
    }

    public void assertProjectPermission(String userId, String projectId, TeamPermission permission) {
        getProjectForPermission(userId, projectId, permission);
    }

    private Project getProjectForPermission(String userId, String projectId, TeamPermission permission) {
        if (teamAccess != null) return teamAccess.requireProject(userId, projectId, permission);
        return getProjectOrThrow(userId, projectId);
    }

    private Project getProjectOrThrow(String userId, String projectId) {
        if (teamAccess != null) return teamAccess.requireProject(userId, projectId);
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    private Project getOwnedProjectOrThrow(String userId, String projectId) {
        if (teamAccess != null) return teamAccess.requireProjectOwner(userId, projectId);
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    public void addTimelineEvent(String projectId, String label, String detail, String type) {
        TimelineEvent te = new TimelineEvent();
        te.setProjectId(projectId);
        te.setLabel(label);
        te.setDetail(detail);
        te.setType(type);
        timelineRepository.save(te);
    }

    private String deriveName(String idea) {
        String clean = idea.trim().replaceAll("[^a-zA-Z0-9\\s]", "");
        String[] words = clean.split("\\s+");
        if (words.length <= 3) return clean.length() > 30 ? clean.substring(0, 30) : clean;
        return String.join(" ", Arrays.copyOfRange(words, 0, 3)) + " Platform";
    }

    private String normalizeSubjectType(String value) {
        String normalized = value == null || value.isBlank() ? "IDEA" : value.trim().toUpperCase(Locale.ROOT);
        if (!SUBJECT_TYPES.contains(normalized)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "subjectType must be IDEA or EXISTING_BUSINESS");
        return normalized;
    }

    private String normalizeAnalysisGoal(String value, String subjectType) {
        String defaultGoal = "EXISTING_BUSINESS".equals(subjectType) ? "FIND_GROWTH_OPPORTUNITIES" : "VALIDATE_DEMAND";
        String normalized = value == null || value.isBlank() ? defaultGoal : value.trim().toUpperCase(Locale.ROOT);
        if (!ANALYSIS_GOALS.contains(normalized)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown analysisGoal");
        return normalized;
    }

    private String normalizeWebsite(String value) {
        String website = optionalText(value);
        if (website == null) return null;
        if (!website.contains("://")) website = "https://" + website;
        try {
            URI uri = URI.create(website);
            if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) || uri.getHost() == null) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "website must be an http(s) URL");
        }
        return website;
    }

    private String optionalText(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private String firstPresent(String first, String second) {
        return optionalText(first) != null ? first : optionalText(second);
    }

    private String initialHypothesis(Project project) {
        String audience = resolveAudience(project);
        if ("EXISTING_BUSINESS".equals(project.getSubjectType())) {
            return switch (project.getAnalysisGoal()) {
                case "ENTER_NEW_MARKET" -> project.getName() + " can find sufficient demand in " + geography(project) + " at a viable price point.";
                case "LAUNCH_NEW_PRODUCT" -> project.getName() + " can launch a new offer that solves a validated customer problem.";
                case "ANALYZE_POSITIONING" -> project.getName() + " can improve positioning for " + audience + " versus current alternatives.";
                case "ANALYZE_COMPETITION" -> project.getName() + " has a testable differentiation opportunity against current competitors.";
                case "VALIDATE_DEMAND" -> project.getName() + " has unmet demand among " + audience + ".";
                default -> project.getName() + " has a testable growth opportunity for " + audience + ".";
            };
        }
        return audience + " experience high friction with current solutions and will pay for a streamlined alternative.";
    }

    private String initialQuestion(Project project) {
        return "EXISTING_BUSINESS".equals(project.getSubjectType())
                ? "Which evidence would confirm the " + project.getAnalysisGoal().toLowerCase().replace('_', ' ') + " opportunity?"
                : "What is the exact buying trigger?";
    }

    private String geography(Project project) {
        return project.getGeography() == null ? "the intended market" : project.getGeography();
    }

    private boolean isValidExperimentTransition(String current, String next) {
        if (current.equals(next)) return true;
        return switch (current) {
            case "draft", "recommended" -> "running".equals(next);
            case "running" -> "paused".equals(next) || "needs_review".equals(next) || "complete".equals(next);
            case "paused" -> "running".equals(next);
            case "needs_review" -> "complete".equals(next);
            case "complete" -> false;
            default -> false;
        };
    }

    private <T> List<T> safeList(List<T> list) {
        return list != null ? new ArrayList<>(list) : Collections.emptyList();
    }

    private record ProjectRelations(
            List<Hypothesis> hypotheses,
            List<Source> sources,
            List<Claim> claims,
            List<Evidence> evidenceList,
            List<Experiment> experiments,
            List<HypothesisEvidenceLink> allLinks,
            List<LandingPage> landingPages,
            List<dev.anlyzr.domain.customdomain.CustomDomain> customDomains,
            List<Prospect> prospects,
            List<OutreachMessage> messages,
            List<Campaign> campaigns,
            List<Branch> branches,
            List<BusinessMetric> metrics,
            List<TimelineEvent> timeline,
            List<ReplyInsight> replyInsights,
            List<MarketingIteration> marketingIterations,
            String subscriptionTier,
            List<AutonomousRunDto> autonomousRuns
    ) {}

    private List<BusinessProjectDto> toDtosBatch(List<Project> projects) {
        if (projects == null || projects.isEmpty()) {
            return List.of();
        }
        if (projects.size() == 1) {
            return List.of(toDto(projects.get(0)));
        }
        List<String> projectIds = projects.stream().map(Project::getId).filter(Objects::nonNull).toList();
        Set<String> ownerIds = projects.stream().map(Project::getUserId).filter(Objects::nonNull).collect(Collectors.toSet());

        Map<String, List<Hypothesis>> hypByProject = safeList(hypothesisRepository.findByProjectIdInOrderByCreatedAtAsc(projectIds))
                .stream().collect(Collectors.groupingBy(Hypothesis::getProjectId));
        List<String> allHypIds = hypByProject.values().stream().flatMap(List::stream).map(Hypothesis::getId).toList();
        Map<String, List<HypothesisEvidenceLink>> linksByHypId = allHypIds.isEmpty() ? Map.of()
                : safeList(linkRepository.findByHypothesisIdIn(allHypIds))
                        .stream().collect(Collectors.groupingBy(HypothesisEvidenceLink::getHypothesisId));

        Map<String, List<Source>> sourcesByProject = safeList(sourceRepository.findByProjectIdInOrderByCapturedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Source::getProjectId));
        Map<String, List<Claim>> claimsByProject = safeList(claimRepository.findByProjectIdIn(projectIds))
                .stream().collect(Collectors.groupingBy(Claim::getProjectId));
        Map<String, List<Evidence>> evidenceByProject = safeList(evidenceRepository.findByProjectIdInOrderByCapturedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Evidence::getProjectId));
        Map<String, List<Experiment>> experimentsByProject = safeList(experimentRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Experiment::getProjectId));
        Map<String, List<LandingPage>> pagesByProject = safeList(landingPageRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(LandingPage::getProjectId));
        Map<String, List<dev.anlyzr.domain.customdomain.CustomDomain>> domainsByProject = customDomainRepository == null ? Map.of()
                : safeList(customDomainRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                        .stream().collect(Collectors.groupingBy(dev.anlyzr.domain.customdomain.CustomDomain::getProjectId));
        Map<String, List<Prospect>> prospectsByProject = safeList(prospectRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Prospect::getProjectId));
        Map<String, List<OutreachMessage>> messagesByProject = safeList(outreachMessageRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(OutreachMessage::getProjectId));
        Map<String, List<Campaign>> campaignsByProject = safeList(campaignRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Campaign::getProjectId));
        Map<String, List<Branch>> branchesByProject = safeList(branchRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                .stream().collect(Collectors.groupingBy(Branch::getProjectId));
        Map<String, List<BusinessMetric>> metricsByProject = safeList(metricRepository.findByProjectIdInOrderByLabelAsc(projectIds))
                .stream().collect(Collectors.groupingBy(BusinessMetric::getProjectId));
        Map<String, List<TimelineEvent>> timelineByProject = safeList(timelineRepository.findByProjectIdInOrderByTimestampDesc(projectIds))
                .stream().collect(Collectors.groupingBy(TimelineEvent::getProjectId));
        Map<String, List<ReplyInsight>> replyInsightsByProject = safeList(replyInsightRepository.findByProjectIdIn(projectIds))
                .stream().collect(Collectors.groupingBy(ReplyInsight::getProjectId));
        Map<String, List<MarketingIteration>> marketingByProject = marketingIterationRepository == null ? Map.of()
                : safeList(marketingIterationRepository.findByProjectIdInOrderByCreatedAtDesc(projectIds))
                        .stream().collect(Collectors.groupingBy(MarketingIteration::getProjectId));
        Map<String, String> tierByUser = ownerIds.isEmpty() ? Map.of()
                : safeList(subscriptionRepository.findByUserIdIn(ownerIds)).stream()
                        .collect(Collectors.toMap(Subscription::getUserId, Subscription::getTier, (a, b) -> a));
        Map<String, List<AutonomousRunDto>> autonomousByProject = autonomousValidationService == null ? Map.of()
                : autonomousValidationService.forProjects(projectIds);

        List<BusinessProjectDto> dtos = new ArrayList<>(projects.size());
        for (Project p : projects) {
            String pid = p.getId();
            List<Hypothesis> pHyps = hypByProject.getOrDefault(pid, List.of());
            List<HypothesisEvidenceLink> pLinks = pHyps.stream()
                    .flatMap(h -> linksByHypId.getOrDefault(h.getId(), List.of()).stream())
                    .toList();
            String tier = tierByUser.getOrDefault(p.getUserId(),
                    subscriptionRepository.findByUserId(p.getUserId()).map(Subscription::getTier).orElse("free"));
            ProjectRelations rel = new ProjectRelations(
                    pHyps,
                    sourcesByProject.getOrDefault(pid, List.of()),
                    claimsByProject.getOrDefault(pid, List.of()),
                    evidenceByProject.getOrDefault(pid, List.of()),
                    experimentsByProject.getOrDefault(pid, List.of()),
                    pLinks,
                    pagesByProject.getOrDefault(pid, List.of()),
                    domainsByProject.getOrDefault(pid, List.of()),
                    prospectsByProject.getOrDefault(pid, List.of()),
                    messagesByProject.getOrDefault(pid, List.of()),
                    campaignsByProject.getOrDefault(pid, List.of()),
                    branchesByProject.getOrDefault(pid, List.of()),
                    metricsByProject.getOrDefault(pid, List.of()),
                    timelineByProject.getOrDefault(pid, List.of()),
                    replyInsightsByProject.getOrDefault(pid, List.of()),
                    marketingByProject.getOrDefault(pid, List.of()),
                    tier,
                    autonomousByProject.getOrDefault(pid, List.of())
            );
            dtos.add(toDto(p, rel));
        }
        return dtos;
    }

    private BusinessProjectDto toDto(Project p) {
        List<Hypothesis> hypList = safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(p.getId()));
        List<String> hypIds = hypList.stream().map(Hypothesis::getId).toList();
        List<HypothesisEvidenceLink> allLinks = hypIds.isEmpty() ? List.of() : safeList(linkRepository.findByHypothesisIdIn(hypIds));
        ProjectRelations rel = new ProjectRelations(
                hypList,
                safeList(sourceRepository.findByProjectIdOrderByCapturedAtDesc(p.getId())),
                safeList(claimRepository.findByProjectId(p.getId())),
                safeList(evidenceRepository.findByProjectIdOrderByCapturedAtDesc(p.getId())),
                safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                allLinks,
                safeList(landingPageRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                customDomainRepository == null ? List.of() : safeList(customDomainRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                safeList(prospectRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                safeList(outreachMessageRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                safeList(campaignRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                safeList(metricRepository.findByProjectIdOrderByLabelAsc(p.getId())),
                safeList(timelineRepository.findByProjectIdOrderByTimestampDesc(p.getId())),
                safeList(replyInsightRepository.findByProjectId(p.getId())),
                marketingIterationRepository == null ? List.of()
                        : safeList(marketingIterationRepository.findByProjectIdOrderByCreatedAtDesc(p.getId())),
                subscriptionRepository.findByUserId(p.getUserId()).map(Subscription::getTier).orElse("free"),
                autonomousValidationService == null ? List.of() : autonomousValidationService.forProject(p.getUserId(), p.getId())
        );
        return toDto(p, rel);
    }

    private BusinessProjectDto toDto(Project p, ProjectRelations rel) {
        List<Hypothesis> hypList = rel.hypotheses();
        Hypothesis currentHyp = hypList.stream().filter(Hypothesis::isCurrent).findFirst()
                .orElse(hypList.isEmpty() ? null : hypList.get(0));

        List<Source> sources = rel.sources();
        Map<String, Source> sourceById = sources.stream()
                .filter(s -> s.getId() != null)
                .collect(Collectors.toMap(Source::getId, s -> s, (a, b) -> a));
        List<Claim> claims = rel.claims();
        List<Evidence> evidenceList = rel.evidenceList();
        List<Experiment> experiments = rel.experiments();
        Map<String, List<Experiment>> experimentsByHypothesis = experiments.stream()
                .filter(ex -> ex.getHypothesisId() != null)
                .collect(Collectors.groupingBy(Experiment::getHypothesisId));

        List<HypothesisEvidenceLink> allLinks = rel.allLinks();
        Map<String, List<HypothesisEvidenceLink>> linksByHypothesis = allLinks.stream()
                .collect(Collectors.groupingBy(HypothesisEvidenceLink::getHypothesisId));

        IcpProfileDto resolvedIcp = resolveIcpProfile(p);
        String resolvedTargetCustomer = !isGenericOrBlankAudience(p.getTargetCustomer(), p.getGeography())
                ? p.getTargetCustomer().trim()
                : formatIcpAudience(resolvedIcp);

        Map<String, HypothesisDto> hypDtoMap = hypList.stream()
                .collect(Collectors.toMap(Hypothesis::getId,
                        h -> toHypothesisDto(h,
                                linksByHypothesis.getOrDefault(h.getId(), List.of()),
                                experimentsByHypothesis.getOrDefault(h.getId(), List.of())
                                        .stream().map(Experiment::getId).toList(),
                                resolvedTargetCustomer,
                                p.getGeography()),
                        (a, b) -> a, LinkedHashMap::new));
        List<HypothesisDto> hypothesisDtos = new ArrayList<>(hypDtoMap.values());
        HypothesisDto currentHypDto = currentHyp != null ? hypDtoMap.get(currentHyp.getId()) : null;

        List<LandingPage> landingPages = rel.landingPages();
        List<dev.anlyzr.domain.customdomain.CustomDomain> customDomains = rel.customDomains();
        List<dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto> customDomainDtos = customDomains.stream()
                .map(this::toCustomDomainDto)
                .toList();
        List<Prospect> prospects = rel.prospects();
        List<OutreachMessage> messages = rel.messages();
        List<Campaign> campaigns = rel.campaigns();
        List<Branch> branches = rel.branches();
        List<BusinessMetric> metrics = rel.metrics();
        List<TimelineEvent> timeline = rel.timeline();
        List<ReplyInsight> replyInsights = rel.replyInsights();
        List<MarketingIteration> marketingIterations = rel.marketingIterations();

        DecisionProvenanceDto sysProv = new DecisionProvenanceDto(
                p.getVerdictReason(),
                p.getStrongestSupport(),
                p.getStrongestContradiction(),
                p.getBiggestUnknown(),
                p.getNextRecommendedAction()
        );

        DecisionProvenanceDto userProv = p.getUserVerdictReason() != null ? new DecisionProvenanceDto(
                p.getUserVerdictReason(),
                p.getUserStrongestSupport(),
                p.getUserStrongestContradiction(),
                p.getUserBiggestUnknown(),
                p.getUserNextRecommendedAction()
        ) : null;

        ValidationRouteDto route = new ValidationRouteDto(
                p.getBusinessCategory() != null ? p.getBusinessCategory() : "b2b_saas",
                "Next buyer test",
                "Ask " + resolvedTargetCustomer + " for a concrete pilot commitment before building.",
                experiments.stream().filter(ex -> currentHyp != null && currentHyp.getId().equals(ex.getHypothesisId()) &&
                        !"complete".equals(ex.getStatus())).findFirst().map(ex -> List.of(ex.getMethod())).orElse(List.of())
        );

        List<LandingPageDto> landingPageDtos = new ArrayList<>(landingPages.size());
        for (int i = 0; i < landingPages.size(); i++) {
            LandingPage lp = landingPages.get(i);
            final int pageIdx = i;
            dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto linkedDomain = customDomainDtos.stream()
                    .filter(d -> (d.landingPageId() != null && d.landingPageId().equals(lp.getId()))
                            || (d.landingPageId() == null && pageIdx == 0))
                    .findFirst()
                    .orElse(null);
            landingPageDtos.add(toLandingPageDto(lp, resolvedTargetCustomer, p.getGeography(), linkedDomain));
        }

        boolean unsupportedHistoricalBuild = "build".equals(p.getUserDecision()) && !"build".equals(p.getRecommendedDecision());
        return new BusinessProjectDto(
                p.getId(),
                p.getUserId(),
                rel.subscriptionTier(),
                p.getName(),
                p.getOriginalIdea(),
                resolvedTargetCustomer,
                p.getSubjectType(),
                p.getAnalysisGoal(),
                p.getWebsite(),
                p.getSubjectDescription(),
                p.getGeography(),
                currentHypDto,
                hypothesisDtos,
                p.getStage(),
                unsupportedHistoricalBuild ? (p.getRecommendedDecision() != null ? p.getRecommendedDecision() : "test_demand") : p.getDecision(),
                p.getUserDecision() != null && !unsupportedHistoricalBuild ? userProv : sysProv,
                p.getRecommendedDecision(),
                sysProv,
                p.getUserDecision(),
                userProv,
                p.getConfidence(),
                computeEvidenceStrengthScores(evidenceList, currentHyp),
                validationRisks(hypothesisDtos, experimentsByHypothesis, resolvedTargetCustomer),
                p.getHealth(),
                route,
                claims.stream().map(this::toClaimDto).toList(),
                evidenceList.stream().map(e -> toEvidenceDto(e, sourceById.get(e.getSourceId()))).toList(),
                sources.stream().map(this::toSourceDto).toList(),
                experiments.stream().map(ex -> toExperimentDto(ex, resolvedTargetCustomer, p.getGeography())).toList(),
                landingPageDtos,
                customDomainDtos,
                resolvedIcp,
                prospects.stream().map(this::toProspectDto).toList(),
                messages.stream().map(this::toOutreachMessageDto).toList(),
                campaigns.stream().map(this::toCampaignDto).toList(),
                replyInsights.stream().map(this::toReplyInsightDto).toList(),
                p.getReplySynthesis() == null ? null : new ReplySynthesisDto(p.getReplySynthesis(), p.getReplyIdeaAdjustment(), p.getReplySynthesisCount()),
                branches.stream().map(this::toBranchDto).toList(),
                rel.autonomousRuns(),
                marketingIterations.stream().map(iteration -> toMarketingIterationDto(iteration, experiments)).toList(),
                metrics.stream().map(m -> new MetricDto(m.getLabel(), m.getValue(), m.getState())).toList(),
                timeline.stream().map(t -> new TimelineEventDto(t.getId(), t.getProjectId(), t.getTimestamp().toString(), t.getLabel(), t.getDetail(), t.getType())).toList(),
                p.getUpdatedAt() != null ? p.getUpdatedAt().toString() : Instant.now().toString(),
                p.isArchived(),
                p.getArchivedAt() != null ? p.getArchivedAt().toString() : null,
                p.isSynthetic(),
                new AnalysisContextDto(
                        p.getSubjectType() != null ? p.getSubjectType() : "IDEA",
                        p.getSubjectDescription() != null ? p.getSubjectDescription() : p.getOriginalIdea(),
                        p.getAnalysisGoal() != null ? p.getAnalysisGoal() : "VALIDATE_DEMAND",
                        "EXISTING_BUSINESS".equals(p.getSubjectType()) ? p.getName() : null,
                        p.getWebsite(),
                        p.getGeography(),
                        sources.stream().filter(s -> "user_supplied".equals(s.getStatus())).map(Source::getTitle).toList(),
                        sources.stream().filter(s -> "retrieved".equals(s.getStatus())).map(Source::getTitle).toList()
                )
        );
    }

    private List<EvidenceScoreDto> computeEvidenceStrengthScores(List<Evidence> evidenceList, Hypothesis currentHyp) {
        String demandQuestion = currentHyp != null && currentHyp.getUnresolvedQuestion() != null
                ? currentHyp.getUnresolvedQuestion()
                : "Which buyer will commit before a product exists?";
        Set<String> dims = new LinkedHashSet<>();
        dims.add("demand");
        for (Evidence e : evidenceList) {
            if (e.getDimension() != null && !e.getDimension().isBlank()) {
                dims.add(e.getDimension().trim());
            }
        }
        List<EvidenceScoreDto> scores = new ArrayList<>();
        for (String dim : dims) {
            List<Evidence> dimEvidence = evidenceList.stream()
                    .filter(e -> dim.equals(e.getDimension()))
                    .toList();
            List<Evidence> observedDemand = "demand".equals(dim)
                    ? evidenceList.stream().filter(e -> "observed_behavior".equals(e.getEvidenceKind()) || "committed_value".equals(e.getEvidenceKind())).toList()
                    : List.of();
            int score;
            List<String> evIds;
            if ("demand".equals(dim) && dimEvidence.isEmpty()) {
                score = observedDemand.size();
                evIds = observedDemand.stream().map(Evidence::getId).toList();
            } else {
                evIds = dimEvidence.stream().map(Evidence::getId).toList();
                int computed = 35;
                boolean hasRealObserved = false;
                for (Evidence ev : dimEvidence) {
                    boolean real = "observed_behavior".equals(ev.getEvidenceKind())
                            || "committed_value".equals(ev.getEvidenceKind())
                            || ("customer_statement".equals(ev.getEvidenceKind()) && !"synthetic".equals(ev.getStatus()));
                    if (real) hasRealObserved = true;
                    if ("contradictory".equals(ev.getStatus())) {
                        computed -= "strong".equals(ev.getStrength()) ? 16 : "medium".equals(ev.getStrength()) ? 12 : 8;
                    } else if (real) {
                        computed += "strong".equals(ev.getStrength()) ? 18 : "medium".equals(ev.getStrength()) ? 14 : 10;
                    } else {
                        computed += "strong".equals(ev.getStrength()) ? 12 : "medium".equals(ev.getStrength()) ? 9 : 6;
                    }
                }
                int cap = hasRealObserved ? 95 : 70;
                score = dimEvidence.isEmpty() ? 0 : Math.min(cap, Math.max(5, computed));
            }
            String question = "demand".equals(dim)
                    ? demandQuestion
                    : "Validate " + dim.replace('_', ' ') + " with real observed customer behavior.";
            scores.add(new EvidenceScoreDto(dim, score, evIds, question));
        }
        return scores;
    }

    private dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto toCustomDomainDto(dev.anlyzr.domain.customdomain.CustomDomain d) {
        if (d == null) return null;
        return new dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto(
                d.getId(),
                d.getProjectId(),
                d.getLandingPageId(),
                d.getDomain(),
                d.getVerificationStatus(),
                d.getVerificationToken(),
                d.getCnameTarget(),
                d.getCreatedAt() != null ? d.getCreatedAt().toString() : null,
                d.getVerifiedAt() != null ? d.getVerifiedAt().toString() : null,
                d.getLastCheckedAt() != null ? d.getLastCheckedAt().toString() : null,
                d.getErrorMessage(),
                "simulated".equalsIgnoreCase(d.getVerificationStatus())
        );
    }

    private List<RiskDto> validationRisks(List<HypothesisDto> hypotheses,
                                          Map<String, List<Experiment>> experimentsByHypothesis,
                                          String resolvedAudience) {
        List<RiskDto> risks = new ArrayList<>();
        for (HypothesisDto hypothesis : hypotheses) {
            List<Experiment> tests = experimentsByHypothesis.getOrDefault(hypothesis.id(), List.of());
            Experiment latestResult = tests.stream()
                    .filter(test -> "complete".equals(test.getStatus()) && test.getResultOutcome() != null)
                    .max(Comparator.comparing(test -> test.getCompletedAt() != null ? test.getCompletedAt() : test.getCreatedAt(),
                            Comparator.nullsFirst(Comparator.naturalOrder())))
                    .orElse(null);
            boolean failedTest = latestResult != null && "failure".equals(latestResult.getResultOutcome());
            boolean contradicted = failedTest || "contradicted".equals(hypothesis.status())
                    || "invalidated".equals(hypothesis.status());
            boolean measuredSupport = latestResult != null && "success".equals(latestResult.getResultOutcome())
                    && "build".equals(latestResult.getDecision());
            if (!contradicted && (measuredSupport || "supported".equals(hypothesis.status()))) continue;

            boolean testing = tests.stream().anyMatch(test ->
                    "running".equals(test.getStatus()) || "needs_review".equals(test.getStatus()));
            String testMethod = tests.stream()
                    .filter(test -> !"complete".equals(test.getStatus()) && !"paused".equals(test.getStatus()))
                    .map(Experiment::getMethod).map(this::optionalText).filter(Objects::nonNull)
                    .findFirst().orElse(null);
            String mitigation = testMethod != null ? testMethod : switch (hypothesis.category()) {
                case "problem" -> "Ask " + resolvedAudience + " to walk through the last time they faced this problem and how they solved it.";
                case "willingness_to_pay" -> "Offer a priced pilot and record how many " + resolvedAudience + " commit.";
                case "acquisition" -> "Test one acquisition channel and measure qualified responses against a predefined threshold.";
                case "positioning" -> "Show " + resolvedAudience + " the offer and a current alternative, then record which they choose and why.";
                default -> "Offer a small pilot to " + resolvedAudience + " and measure commitments against a predefined threshold.";
            };
            if (contradicted && testMethod == null) {
                mitigation = "Review the contradictory signal and revise the hypothesis before retesting. " + mitigation;
            }

            String category = switch (hypothesis.category()) {
                case "acquisition" -> "distribution";
                case "willingness_to_pay" -> "business";
                default -> "market";
            };
            String severity = contradicted && hypothesis.riskiest() ? "critical"
                    : contradicted || hypothesis.riskiest() ? "high" : "medium";
            String title = (contradicted ? "Contradicted assumption: " : "Unvalidated assumption: ") + hypothesis.statement();
            risks.add(new RiskDto(hypothesis.id(), category, title, severity, contradicted ? "high" : "medium",
                    hypothesis.contradictingEvidenceIds(), mitigation, testing ? "testing" : "open"));
        }
        List<String> severityOrder = List.of("critical", "high", "medium");
        risks.sort(Comparator.comparingInt(risk -> severityOrder.indexOf(risk.severity())));
        return risks;
    }

    private HypothesisDto toHypothesisDto(Hypothesis h) {
        List<HypothesisEvidenceLink> links = safeList(linkRepository.findByHypothesisId(h.getId()));
        List<String> experimentIds = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(h.getProjectId())).stream()
                .filter(ex -> h.getId().equals(ex.getHypothesisId())).map(Experiment::getId).toList();
        return toHypothesisDto(h, links, experimentIds);
    }

    private HypothesisDto toHypothesisDto(Hypothesis h, List<HypothesisEvidenceLink> links, List<String> experimentIds) {
        return toHypothesisDto(h, links, experimentIds, null, null);
    }

    private HypothesisDto toHypothesisDto(Hypothesis h, List<HypothesisEvidenceLink> links, List<String> experimentIds,
                                          String fallbackAudience, String projectGeography) {
        List<String> supporting = links.stream().filter(l -> "supports".equals(l.getRelationship())).map(HypothesisEvidenceLink::getEvidenceId).toList();
        List<String> contradicting = links.stream().filter(l -> "contradicts".equals(l.getRelationship())).map(HypothesisEvidenceLink::getEvidenceId).toList();
        String targetCustomer = !isGenericOrBlankAudience(h.getTargetCustomer(), projectGeography)
                ? h.getTargetCustomer().trim()
                : firstNonBlank(fallbackAudience, "Operations & Product Lead");

        return new HypothesisDto(
                h.getId(),
                h.getProjectId(),
                h.getCategory(),
                h.getStatement(),
                targetCustomer,
                h.getStatus(),
                h.getConfidence(),
                supporting,
                contradicting,
                experimentIds,
                h.getUnresolvedQuestion(),
                h.getChangedFromParent(),
                h.getCreatedAt() != null ? h.getCreatedAt().toString() : Instant.now().toString(),
                h.getUpdatedAt() != null ? h.getUpdatedAt().toString() : Instant.now().toString(),
                h.isRiskiest(),
                h.getRiskRationale()
        );
    }

    private ClaimDto toClaimDto(Claim c) {
        return new ClaimDto(c.getId(), c.getProjectId(), c.getText(), c.getAssumptionType(), c.getConfidence(), c.getStatus(), List.of());
    }

    private EvidenceDto toEvidenceDto(Evidence e, Source linkedSource) {
        String kind = e.getEvidenceKind();
        if (kind == null || "manual_observation".equals(kind)) {
            kind = switch (e.getStatus() != null ? e.getStatus() : "unverified") {
                case "synthetic", "inferred", "discovered" -> "assumption";
                case "retrieved" -> "external_research";
                default -> "customer_statement";
            };
        }
        String provenance = e.getProvenance();
        if (provenance == null && linkedSource != null) {
            provenance = linkedSource.getProvenance();
        }
        if (provenance == null) {
            boolean isRealObserved = "observed_behavior".equals(kind)
                    || "committed_value".equals(kind)
                    || ("customer_statement".equals(kind)
                        && !"synthetic".equals(e.getStatus())
                        && !"inferred".equals(e.getStatus())
                        && !"discovered".equals(e.getStatus()));
            provenance = isRealObserved ? "real_observed" : "desk_research";
        }
        Integer sentimentScore = e.getSentimentScore();
        List<String> objectionTags = e.getObjectionTags();
        if (sentimentScore == null && linkedSource != null) {
            sentimentScore = linkedSource.getSentimentScore();
        }
        if (objectionTags == null && linkedSource != null) {
            objectionTags = linkedSource.getObjectionTags();
        }
        if (linkedSource != null && "outreach_reply".equals(linkedSource.getType())) {
            String replyLabel = extractReplyLabelFromSourceTitle(linkedSource.getTitle());
            if (sentimentScore == null && replyLabel != null) {
                sentimentScore = ProjectOutreachService.defaultSentimentForLabel(replyLabel);
            }
            if (objectionTags == null && replyLabel != null) {
                objectionTags = ProjectOutreachService.defaultObjectionTagsForLabel(replyLabel);
            }
        }
        String capturedAt = e.getCapturedAt() != null ? e.getCapturedAt().toString() : Instant.now().toString();
        return new EvidenceDto(e.getId(), e.getProjectId(), e.getClaimId(), e.getSummary(), e.getSourceId(), e.getStatus(), e.getStrength(), e.getDimension(), capturedAt, kind, kind, provenance, sentimentScore, objectionTags);
    }

    private SourceDto toSourceDto(Source s) {
        String kind = s.getKind();
        if (kind == null) {
            kind = switch (s.getType() != null ? s.getType() : "") {
                case "interview", "outreach_reply", "user_observation" -> "customer_statement";
                case "analytics_event" -> "observed_behavior";
                case "market_report", "website", "dataset", "uploaded_document" -> "external_research";
                default -> "synthetic".equals(s.getStatus()) ? "assumption" : "external_research";
            };
        }
        String provenance = s.getProvenance();
        if (provenance == null) {
            boolean isReal = ("observed_behavior".equals(kind) || "committed_value".equals(kind) || "customer_statement".equals(kind))
                    && !"synthetic".equals(s.getStatus()) && !"inferred".equals(s.getStatus()) && !"discovered".equals(s.getStatus());
            provenance = isReal ? "real_observed" : "desk_research";
        }
        Integer sentimentScore = s.getSentimentScore();
        List<String> objectionTags = s.getObjectionTags();
        if ("outreach_reply".equals(s.getType())) {
            String replyLabel = extractReplyLabelFromSourceTitle(s.getTitle());
            if (sentimentScore == null && replyLabel != null) {
                sentimentScore = ProjectOutreachService.defaultSentimentForLabel(replyLabel);
            }
            if (objectionTags == null && replyLabel != null) {
                objectionTags = ProjectOutreachService.defaultObjectionTagsForLabel(replyLabel);
            }
        }
        String capturedAt = s.getCapturedAt() != null ? s.getCapturedAt().toString() : Instant.now().toString();
        return new SourceDto(s.getId(), s.getProjectId(), s.getTitle(), s.getType(), s.getPublisher(), s.getUrl(), s.getStatus(), s.getNote(), capturedAt, kind, provenance, sentimentScore, objectionTags);
    }

    private String extractReplyLabelFromSourceTitle(String title) {
        if (title == null) return null;
        for (String label : List.of("pilot_interest", "interview_accepted", "price_concern", "timing_concern", "wrong_person", "objection", "negative", "positive")) {
            if (title.contains(label)) return label;
        }
        return null;
    }

    private ExperimentDto toExperimentDto(Experiment ex) {
        return toExperimentDto(ex, null, null);
    }

    private ExperimentDto toExperimentDto(Experiment ex, String fallbackAudience, String projectGeography) {
        String audience = !isGenericOrBlankAudience(ex.getAudience(), projectGeography)
                ? ex.getAudience().trim()
                : firstNonBlank(fallbackAudience, "Operations & Product Lead");
        String metricLabel = ex.getTargetMetricLabel() != null && !ex.getTargetMetricLabel().isBlank()
                ? ex.getTargetMetricLabel().trim()
                : "Target Outcome Rate";
        String unitSuffix = "percent".equalsIgnoreCase(ex.getMetricUnit()) ? "%" : "";
        String metricTarget = ex.getTargetMetricValue() != null && !ex.getTargetMetricValue().isBlank()
                ? ex.getTargetMetricValue().trim()
                : (ex.getSuccessThreshold() != null
                        ? ex.getSuccessThreshold().stripTrailingZeros().toPlainString() + unitSuffix
                        : "10%");
        String metricCurrent = ex.getActualValue() != null
                ? ex.getActualValue().stripTrailingZeros().toPlainString() + unitSuffix
                : ("percent".equalsIgnoreCase(ex.getMetricUnit()) ? "0%" : "0");
        String metricState = switch (ex.getResultOutcome() != null ? ex.getResultOutcome() : "") {
            case "success" -> "met";
            case "failure" -> "missed";
            case "inconclusive" -> "behind";
            default -> "running".equals(ex.getStatus()) ? "on_track" : "unknown";
        };
        List<MetricDto> expMetrics = List.of(new MetricDto(metricLabel, metricTarget, metricCurrent, metricState));
        return new ExperimentDto(
                ex.getId(),
                ex.getProjectId(),
                ex.getType(),
                ex.getStatus(),
                ex.getHypothesis(),
                ex.getMethod(),
                audience,
                ex.getExpectedOutcome(),
                ex.getActualOutcome(),
                ex.getStartDate() != null ? ex.getStartDate().toString() : null,
                expMetrics,
                safeList(ex.getEvidenceGenerated()),
                ex.getInterpretation(),
                ex.getDecision(),
                ex.getHypothesisId(),
                ex.getTargetMetricLabel(),
                ex.getTargetMetricValue(),
                ex.getThresholdOperator(),
                ex.getThresholdValue(),
                ex.getActualValue(),
                ex.getResultOutcome(),
                ex.getRationale(),
                ex.getEvidenceKind(),
                ex.getCompletedAt() != null ? ex.getCompletedAt().toString() : null,
                ex.getSuccessThreshold() != null ? new ExperimentDecisionRuleDto(ex.getSuccessThreshold(), ex.getFailureThreshold(), ex.getMinimumSampleSize(), ex.getMetricUnit()) : null,
                ex.getActualValue(),
                ex.getObservedSampleSize(),
                ex.getRationale(),
                ex.getEvidenceKind()
        );
    }

    private LandingPageDto toLandingPageDto(LandingPage lp) {
        return toLandingPageDto(lp, null, null, null);
    }

    private LandingPageDto toLandingPageDto(LandingPage lp, String fallbackAudience) {
        return toLandingPageDto(lp, fallbackAudience, null, null);
    }

    private LandingPageDto toLandingPageDto(LandingPage lp, String fallbackAudience, String projectGeography) {
        return toLandingPageDto(lp, fallbackAudience, projectGeography, null);
    }

    private LandingPageDto toLandingPageDto(LandingPage lp, String fallbackAudience, String projectGeography,
                                            dev.anlyzr.api.customdomain.CustomDomainDtos.CustomDomainDto customDomain) {
        String audience = !isGenericOrBlankAudience(lp.getAudience(), projectGeography)
                ? lp.getAudience().trim()
                : firstNonBlank(fallbackAudience, "Operations & Product Lead");
        return new LandingPageDto(
                lp.getId(),
                lp.getProjectId(),
                lp.getSlug(),
                lp.getHypothesisId(),
                lp.getHypothesis(),
                audience,
                lp.getHeadline(),
                lp.getSubheadline(),
                lp.getValueProposition(),
                safeList(lp.getValuePropBullets()),
                lp.getCta(),
                safeList(lp.getTrustElements()),
                lp.getTrustDisclaimerText(),
                lp.getPricingSignal(),
                lp.getSuccessCriteria(),
                lp.getState(),
                lp.getVisitorCount(),
                lp.getCtaClickCount(),
                lp.getSignupCount(),
                lp.getPublishedAt() != null ? lp.getPublishedAt().toString() : null,
                customDomain
        );
    }

    private ProspectDto toProspectDto(Prospect p) {
        List<ContactDto> contacts = List.of();
        String buyer = p.getSuggestedBuyer();
        if (buyer != null && !buyer.isBlank()) {
            String trimmedBuyer = buyer.trim();
            String contactName = trimmedBuyer;
            String contactRole = trimmedBuyer;
            int paren = trimmedBuyer.indexOf('(');
            if (paren > 0) {
                contactName = trimmedBuyer.substring(0, paren).trim();
                int closeParen = trimmedBuyer.lastIndexOf(')');
                contactRole = closeParen > paren
                        ? trimmedBuyer.substring(paren + 1, closeParen).trim()
                        : trimmedBuyer.substring(paren + 1).trim();
            }
            String conf = "verified".equalsIgnoreCase(p.getVerificationState()) ? "high" : "medium";
            contacts = List.of(new ContactDto("contact-" + p.getId(), contactName, contactRole, conf));
        }
        String channel = (p.getRecipientEmail() != null && !p.getRecipientEmail().isBlank())
                ? "Email"
                : ((p.getWebsite() != null && !p.getWebsite().isBlank()) ? "Web / LinkedIn" : "Direct Outreach");
        return new ProspectDto(
                p.getId(),
                p.getProjectId(),
                p.getCompany(),
                p.getWebsite(),
                p.getIndustry(),
                p.getLocation(),
                p.getEmployeeCount(),
                p.getFitScore(),
                p.getReasonForFit() != null ? p.getReasonForFit() : "",
                p.getProbablePain(),
                p.getSuggestedBuyer(),
                p.getRecipientEmail(),
                contacts,
                p.getState(),
                p.getVerificationState(),
                channel
        );
    }

    private OutreachMessageDto toOutreachMessageDto(OutreachMessage msg) {
        return new OutreachMessageDto(
                msg.getId(),
                msg.getProjectId(),
                msg.getProspectId(),
                msg.getCampaignId(),
                msg.getSubject(),
                msg.getBody(),
                msg.getReviewState(),
                msg.getRiskReason()
        );
    }

    private CampaignDto toCampaignDto(Campaign c) {
        return new CampaignDto(
                c.getId(),
                c.getProjectId(),
                c.getName(),
                c.getTarget(),
                c.getPainHypothesis(),
                c.getValueProp(),
                c.getAsk(),
                c.getTone(),
                c.getBatchSize(),
                safeList(c.getExclusions()),
                c.getStatus(),
                c.getReadyProspectIds() != null ? new ArrayList<>(c.getReadyProspectIds()) : List.of(),
                c.getNeedsReviewProspectIds() != null ? new ArrayList<>(c.getNeedsReviewProspectIds()) : List.of(),
                c.getRejectedProspectIds() != null ? new ArrayList<>(c.getRejectedProspectIds()) : List.of()
        );
    }

    private ReplyInsightDto toReplyInsightDto(ReplyInsight ri) {
        return new ReplyInsightDto(ri.getId(), ri.getLabel(), ri.getCount(), ri.getEvidenceId());
    }

    private BranchDto toBranchDto(Branch b) {
        return new BranchDto(
                b.getId(),
                b.getProjectId(),
                b.getParentBranchId(),
                b.getSupportingExperimentId(),
                b.getSupportingEvidenceId(),
                b.getName(),
                b.getReason(),
                safeList(b.getAssumptionsChanged()),
                b.getChangedTargetCustomer(),
                b.getChangedValueProp(),
                b.getUnresolvedQuestion(),
                b.getIntendedExperiment(),
                b.getVerdict(),
                b.getStatus(),
                b.getConfidence(),
                b.getCreatedAt() != null ? b.getCreatedAt().toString() : Instant.now().toString(),
                b.getPivotType()
        );
    }

    private MarketingIterationDto toMarketingIterationDto(MarketingIteration iteration, List<Experiment> experiments) {
        Experiment linked = experiments.stream().filter(exp -> Objects.equals(exp.getId(), iteration.getExperimentId())).findFirst().orElse(null);
        String performance = "Not measured";
        String conclusion = linked == null ? "No experiment linked." : "Draft experiment: set measurement thresholds before starting.";
        if (linked != null && Set.of("running", "paused", "needs_review").contains(linked.getStatus())) {
            performance = "Measurement pending";
            conclusion = "Awaiting a recorded experiment result.";
        } else if (linked != null && "complete".equals(linked.getStatus())) {
            performance = linked.getActualOutcome() == null ? "Result recorded" : linked.getActualOutcome();
            conclusion = linked.getInterpretation() != null ? linked.getInterpretation()
                    : linked.getRationale() != null ? linked.getRationale() : "Review the recorded result and its evidence.";
        }
        return new MarketingIterationDto(iteration.getId(), iteration.getProjectId(), iteration.getPreviousMessage(),
                iteration.getNewHypothesis(), iteration.getNewPositioning(), iteration.getHeadline(),
                iteration.getValueProposition(), iteration.getCta(), iteration.getChannel(),
                iteration.getExpectedEffect(), performance, conclusion);
    }

    private void recordAudit(String userId, String projectId, String action) {
        if (audit != null) audit.record(userId, projectId, action, "PROJECT", projectId, "SUCCEEDED");
    }
}
