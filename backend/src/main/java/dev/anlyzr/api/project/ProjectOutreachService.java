package dev.anlyzr.api.project;

import dev.anlyzr.api.audit.OperationalAuditService;
import java.time.Instant;
import dev.anlyzr.api.outreach.OutreachQueueIntegrityService;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.api.subscription.SubscriptionService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.config.SharedRateLimiter;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.evidence.Claim;
import dev.anlyzr.domain.evidence.ClaimRepository;
import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.EvidenceRepository;
import dev.anlyzr.domain.evidence.Source;
import dev.anlyzr.domain.evidence.SourceRepository;
import dev.anlyzr.domain.experiment.Experiment;
import dev.anlyzr.domain.experiment.ExperimentRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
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
import dev.anlyzr.domain.timeline.TimelineEvent;
import dev.anlyzr.domain.timeline.TimelineRepository;
import dev.anlyzr.research.MarketResearchEngine;
import dev.anlyzr.research.TavilySearchClient;
import dev.anlyzr.research.TavilySearchDto;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.util.*;

@Service
@Transactional
public class ProjectOutreachService {

    public static final Set<String> PROSPECT_STATES = Set.of(
            "discovered", "qualified", "rejected", "needs_review",
            "approved", "contacted", "replied", "interested", "interview", "pilot", "waitlist", "not_interested", "bounced");
    public static final Set<String> PROSPECT_VERIFICATION_STATES = Set.of("synthetic", "needs_review", "verified", "failed");
    public static final Set<String> MESSAGE_REVIEW_STATES = Set.of("draft", "needs_review", "approved", "rejected", "ready");
    private static final Set<String> OPEN_CAMPAIGN_STATUSES = Set.of("draft", "ready", "paused");
    public static final Set<String> REPLY_LABELS = Set.of(
            "positive", "negative", "objection", "interview_accepted",
            "pilot_interest", "wrong_person", "price_concern", "timing_concern");

    @Value("${ANLYZR_RESEARCH_RATE_LIMIT_PER_WORKSPACE:5}")
    private int maxResearchPerWorkspace = 5;

    private final ProjectRepository projectRepository;
    private final ProspectRepository prospectRepository;
    private final CampaignRepository campaignRepository;
    private final OutreachMessageRepository outreachMessageRepository;
    private final SourceRepository sourceRepository;
    private final ClaimRepository claimRepository;
    private final EvidenceRepository evidenceRepository;
    private final ReplyInsightRepository replyInsightRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionService subscriptionService;
    private final TimelineRepository timelineRepository;
    private final HypothesisRepository hypothesisRepository;
    private final ExperimentRepository experimentRepository;
    private final TeamAccessService teamAccess;
    private final OperationalAuditService audit;
    private final OutreachQueueIntegrityService outreachQueueIntegrity;
    private final TavilySearchClient tavilySearchClient;
    private final SharedRateLimiter researchLimiter;

    public ProjectOutreachService(
            ProjectRepository projectRepository,
            ProspectRepository prospectRepository,
            CampaignRepository campaignRepository,
            OutreachMessageRepository outreachMessageRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            ReplyInsightRepository replyInsightRepository,
            SubscriptionRepository subscriptionRepository,
            SubscriptionService subscriptionService,
            TimelineRepository timelineRepository,
            HypothesisRepository hypothesisRepository,
            ExperimentRepository experimentRepository,
            TeamAccessService teamAccess,
            OperationalAuditService audit,
            OutreachQueueIntegrityService outreachQueueIntegrity
    ) {
        this(projectRepository, prospectRepository, campaignRepository, outreachMessageRepository,
                sourceRepository, claimRepository, evidenceRepository, replyInsightRepository,
                subscriptionRepository, subscriptionService, timelineRepository,
                hypothesisRepository, experimentRepository, teamAccess, audit, outreachQueueIntegrity, null, null);
    }

    public ProjectOutreachService(
            ProjectRepository projectRepository,
            ProspectRepository prospectRepository,
            CampaignRepository campaignRepository,
            OutreachMessageRepository outreachMessageRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            ReplyInsightRepository replyInsightRepository,
            SubscriptionRepository subscriptionRepository,
            SubscriptionService subscriptionService,
            TimelineRepository timelineRepository,
            HypothesisRepository hypothesisRepository,
            ExperimentRepository experimentRepository,
            TeamAccessService teamAccess,
            OperationalAuditService audit,
            OutreachQueueIntegrityService outreachQueueIntegrity,
            TavilySearchClient tavilySearchClient
    ) {
        this(projectRepository, prospectRepository, campaignRepository, outreachMessageRepository,
                sourceRepository, claimRepository, evidenceRepository, replyInsightRepository,
                subscriptionRepository, subscriptionService, timelineRepository,
                hypothesisRepository, experimentRepository, teamAccess, audit, outreachQueueIntegrity,
                tavilySearchClient, null);
    }

    @Autowired
    public ProjectOutreachService(
            ProjectRepository projectRepository,
            ProspectRepository prospectRepository,
            CampaignRepository campaignRepository,
            OutreachMessageRepository outreachMessageRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            ReplyInsightRepository replyInsightRepository,
            SubscriptionRepository subscriptionRepository,
            SubscriptionService subscriptionService,
            TimelineRepository timelineRepository,
            HypothesisRepository hypothesisRepository,
            ExperimentRepository experimentRepository,
            @Autowired(required = false) TeamAccessService teamAccess,
            @Autowired(required = false) OperationalAuditService audit,
            @Autowired(required = false) OutreachQueueIntegrityService outreachQueueIntegrity,
            @Autowired(required = false) TavilySearchClient tavilySearchClient,
            @Autowired(required = false) SharedRateLimiter researchLimiter
    ) {
        this.projectRepository = projectRepository;
        this.prospectRepository = prospectRepository;
        this.campaignRepository = campaignRepository;
        this.outreachMessageRepository = outreachMessageRepository;
        this.sourceRepository = sourceRepository;
        this.claimRepository = claimRepository;
        this.evidenceRepository = evidenceRepository;
        this.replyInsightRepository = replyInsightRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.subscriptionService = subscriptionService;
        this.timelineRepository = timelineRepository;
        this.hypothesisRepository = hypothesisRepository;
        this.experimentRepository = experimentRepository;
        this.teamAccess = teamAccess;
        this.audit = audit;
        this.outreachQueueIntegrity = outreachQueueIntegrity;
        this.tavilySearchClient = tavilySearchClient;
        this.researchLimiter = researchLimiter;
    }

    public Project createProspect(String userId, String projectId, CreateProspectReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req == null || isBlank(req.name()) || isBlank(req.company()) || isBlank(req.role())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name, company, and role are required");
        }
        String normalizedEmail = null;
        if (!isBlank(req.email())) {
            normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
            if (normalizedEmail.length() > 255 || !normalizedEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid recipient email is required");
            }
        }
        Prospect prospect = new Prospect();
        prospect.setProjectId(projectId);
        prospect.setCompany(req.company().trim());
        prospect.setSuggestedBuyer(req.name().trim() + " (" + req.role().trim() + ")");
        prospect.setRecipientEmail(normalizedEmail);
        prospect.setFitScore(80);
        prospect.setReasonForFit("Manually added prospect (" + req.role().trim() + ")");
        prospect.setState("discovered");
        prospect.setVerificationState("needs_review");
        prospectRepository.save(prospect);

        addTimelineEvent(projectId, "Prospect added",
                "Added prospect " + prospect.getSuggestedBuyer() + " at " + prospect.getCompany() + ".", "outreach");
        recordAudit(userId, projectId, "PROSPECT_CREATED");
        return projectRepository.save(project);
    }

    public Project discoverProspects(String userId, String projectId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (tavilySearchClient == null || !tavilySearchClient.isConfigured()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Prospect discovery is unavailable because web search (TAVILY_API_KEY) is not configured.");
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
            subscriptionService.consumeCredits(project.getUserId(), 1);
        }
        String query = buildProspectDiscoveryQuery(project);
        Optional<TavilySearchDto.SearchResponse> responseOpt = tavilySearchClient.search(query, "basic", null);
        if (responseOpt.isEmpty() || responseOpt.get().results() == null) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Prospect discovery failed because the web search provider is unavailable or returned no results.");
        }

        List<Prospect> existing = safeList(prospectRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
        Set<String> existingKeys = new HashSet<>();
        for (Prospect p : existing) {
            if (!isBlank(p.getCompany())) existingKeys.add(p.getCompany().trim().toLowerCase(Locale.ROOT));
            if (!isBlank(p.getWebsite())) existingKeys.add(MarketResearchEngine.extractPublisherDomain(p.getWebsite()));
        }

        String buyerRole = !ProjectService.isGenericOrBlankAudience(project.getIcpBuyerRole(), project.getGeography())
                ? project.getIcpBuyerRole().trim()
                : ProjectService.resolveAudienceFromProject(project);
        String industry = (project.getIcpIndustries() != null && !project.getIcpIndustries().isEmpty()
                && !isBlank(project.getIcpIndustries().get(0)))
                ? project.getIcpIndustries().get(0).trim() : null;
        String location = !isBlank(project.getIcpGeography()) ? project.getIcpGeography().trim()
                : (!isBlank(project.getGeography()) ? project.getGeography().trim() : null);
        String employeeCount = !isBlank(project.getIcpCompanySize()) ? project.getIcpCompanySize().trim() : null;
        String probablePain = !isBlank(project.getIcpLikelyPain()) ? project.getIcpLikelyPain().trim() : null;

        List<Prospect> discovered = new ArrayList<>();
        int usableCount = 0;
        for (TavilySearchDto.SearchResultItem item : responseOpt.get().results()) {
            if (discovered.size() >= 5) break;
            if (item == null || !isUsableHttpUrl(item.url())) continue;
            usableCount++;

            String url = item.url().trim();
            if (url.length() > 2000) url = url.substring(0, 2000);
            String domain = MarketResearchEngine.extractPublisherDomain(url);
            String company = extractCompanyName(item.title(), domain);
            String companyKey = company.toLowerCase(Locale.ROOT);
            if (!existingKeys.add(companyKey) || !existingKeys.add(domain)) {
                continue;
            }

            Prospect prospect = new Prospect();
            prospect.setProjectId(projectId);
            prospect.setCompany(company);
            prospect.setWebsite(url);
            prospect.setRecipientEmail(null);
            prospect.setIndustry(industry);
            prospect.setLocation(location);
            prospect.setEmployeeCount(employeeCount);
            prospect.setProbablePain(probablePain);
            prospect.setSuggestedBuyer(buyerRole);
            prospect.setFitScore(item.score() != null
                    ? Math.max(40, Math.min(95, (int) Math.round(item.score() * 100)))
                    : 70);
            String snippet = !isBlank(item.content()) ? item.content().trim() : "Discovered via web search for ICP: " + query;
            if (snippet.length() > 400) snippet = snippet.substring(0, 400);
            prospect.setReasonForFit(snippet);
            prospect.setState("discovered");
            prospect.setVerificationState("needs_review");
            discovered.add(prospect);
        }

        if (usableCount == 0) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Prospect discovery returned no usable company results for this ICP.");
        }

        if (!discovered.isEmpty()) {
            prospectRepository.saveAll(discovered);
            addTimelineEvent(projectId, "Prospects discovered",
                    "Discovered " + discovered.size() + " ICP prospect(s) via web search.", "outreach");
            recordAudit(userId, projectId, "PROSPECTS_DISCOVERED");
        }
        return projectRepository.save(project);
    }

    public Project updateProspectState(String userId, String projectId, String pId, String state, String verificationState, String recipientEmail) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (outreachQueueIntegrity != null) {
            outreachQueueIntegrity.lockProject(projectId);
            if (recipientEmail != null || verificationState != null) {
                outreachQueueIntegrity.requireRecipientEditable(projectId, pId);
            }
        }
        Prospect p = prospectRepository.findByIdAndProjectId(pId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));
        if (state != null && !PROSPECT_STATES.contains(state)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid prospect state");
        }
        if (verificationState != null && !PROSPECT_VERIFICATION_STATES.contains(verificationState)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid prospect verification state");
        }
        if (state != null) p.setState(state);
        if (recipientEmail != null) {
            String normalizedEmail = recipientEmail.trim().toLowerCase(Locale.ROOT);
            if (normalizedEmail.length() > 255 || !normalizedEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A valid recipient email is required");
            }
            if (!normalizedEmail.equals(p.getRecipientEmail()) && verificationState == null) {
                p.setVerificationState("needs_review");
            }
            p.setRecipientEmail(normalizedEmail);
        }
        if (verificationState != null) p.setVerificationState(verificationState);
        if ("verified".equals(p.getVerificationState()) && p.getRecipientEmail() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A verified prospect requires a recipient email");
        }
        prospectRepository.save(p);

        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "PROSPECT_UPDATED");
        return projectRepository.save(project);
    }

    public Project bulkUpdateProspects(String userId, String projectId, BulkUpdateProspectsReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        if (req.action() == null || !Set.of("approve", "reject", "needs_review", "add_to_campaign").contains(req.action())
                || req.prospectIds() == null || req.prospectIds().stream().anyMatch(id -> id == null || id.isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid bulk prospect update");
        }
        if ("add_to_campaign".equals(req.action()) && (req.campaignId() == null || req.campaignId().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A campaign is required");
        }
        requireCampaignReference(projectId, req.campaignId());
        List<Prospect> prospects = safeList(prospectRepository.findByIdInAndProjectId(req.prospectIds(), projectId));
        if (prospects.size() != new HashSet<>(req.prospectIds()).size()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found");
        }

        for (Prospect p : prospects) {
            if ("approve".equals(req.action())) p.setState("approved");
            else if ("reject".equals(req.action())) p.setState("rejected");
            else if ("needs_review".equals(req.action())) p.setState("needs_review");
        }
        prospectRepository.saveAll(prospects);

        if ("add_to_campaign".equals(req.action())) {
            List<OutreachMessage> selectedMessages = new ArrayList<>();
            for (Prospect prospect : prospects) {
                for (OutreachMessage message : safeList(outreachMessageRepository.findByProjectIdAndProspectId(projectId, prospect.getId()))) {
                    if (message.getCampaignId() == null || message.getCampaignId().isBlank()
                            || req.campaignId().equals(message.getCampaignId())) {
                        message.setCampaignId(req.campaignId());
                        selectedMessages.add(message);
                    }
                }
            }
            outreachMessageRepository.saveAll(selectedMessages);
            syncCampaignMessageStates(projectId, req.campaignId());
        }

        recordAudit(userId, projectId, "PROSPECTS_BULK_UPDATED");
        return project;
    }

    public Project createCampaign(String userId, String projectId, ProjectController.CreateCampaignReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Campaign campaign = createDefaultCampaign(project, req);
        addTimelineEvent(projectId, "Outreach campaign created",
                "Created campaign " + campaign.getName() + " targeting " + campaign.getTarget() + ".", "outreach");
        recordAudit(userId, projectId, "CAMPAIGN_CREATED");
        return projectRepository.save(project);
    }

    public Campaign ensureActiveCampaign(Project project) {
        List<Campaign> existing = safeList(campaignRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()));
        for (Campaign c : existing) {
            if (c.getStatus() != null && OPEN_CAMPAIGN_STATUSES.contains(c.getStatus().toLowerCase(Locale.ROOT))) {
                return c;
            }
        }
        return createDefaultCampaign(project, null);
    }

    private Campaign createDefaultCampaign(Project project, ProjectController.CreateCampaignReq req) {
        Hypothesis activeHyp = resolveActiveHypothesis(project.getId());
        String projectName = !isBlank(project.getName()) ? project.getName().trim() : "Outreach";
        String defaultName = projectName + " · Initial Outreach";
        String defaultTarget = ProjectService.resolveAudienceFromProject(project);
        String defaultPain = firstNonBlank(
                project.getIcpLikelyPain(),
                activeHyp != null ? activeHyp.getUnresolvedQuestion() : null,
                "Manual workflow friction slowing down the team"
        );
        String defaultValueProp = firstNonBlank(
                activeHyp != null ? activeHyp.getStatement() : null,
                project.getOriginalIdea(),
                project.getSubjectDescription(),
                projectName
        );
        String defaultAsk = "10-minute feedback call or early pilot";
        String defaultTone = "direct";

        Campaign campaign = new Campaign();
        campaign.setProjectId(project.getId());
        campaign.setName(req != null && !isBlank(req.name()) ? req.name().trim() : defaultName);
        campaign.setTarget(req != null && !isBlank(req.target()) ? req.target().trim() : defaultTarget);
        campaign.setPainHypothesis(req != null && !isBlank(req.painHypothesis()) ? req.painHypothesis().trim() : defaultPain);
        campaign.setValueProp(req != null && !isBlank(req.valueProp()) ? req.valueProp().trim() : defaultValueProp);
        campaign.setAsk(req != null && !isBlank(req.ask()) ? req.ask().trim() : defaultAsk);
        campaign.setTone(req != null && !isBlank(req.tone()) ? req.tone().trim().toLowerCase(Locale.ROOT) : defaultTone);
        campaign.setStatus("draft");
        return campaignRepository.save(campaign);
    }

    private Hypothesis resolveActiveHypothesis(String projectId) {
        return hypothesisRepository.findCurrentByProjectId(projectId)
                .orElseGet(() -> {
                    List<Hypothesis> hypotheses = safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(projectId));
                    return hypotheses.isEmpty() ? null : hypotheses.get(0);
                });
    }

    public Project saveOutreachMessage(String userId, String projectId, SaveOutreachMessageReq req) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        requireMessageReviewState(req.reviewState());
        String normalizedReviewState = normalizeReviewState(req.reviewState());
        if ("approved".equals(normalizedReviewState)) {
            getProjectForPermission(userId, projectId, TeamPermission.OUTREACH_SEND);
        }
        if (outreachQueueIntegrity != null) {
            outreachQueueIntegrity.lockProject(projectId);
            if (req.id() != null && !req.id().isBlank()) outreachQueueIntegrity.requireMessageEditable(req.id());
        }
        if (req.prospectId() == null || req.prospectId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A prospect is required");
        }
        prospectRepository.findByIdAndProjectId(req.prospectId(), projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));
        requireCampaignReference(projectId, req.campaignId());
        OutreachMessage msg;
        if (req.id() != null && !req.id().isBlank()) {
            msg = outreachMessageRepository.findByIdAndProjectId(req.id(), projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Outreach message not found"));
            if ("approved".equals(normalizeReviewState(msg.getReviewState()))) {
                getProjectForPermission(userId, projectId, TeamPermission.OUTREACH_SEND);
            }
        } else {
            msg = new OutreachMessage();
        }

        String previousCampaignId = msg.getCampaignId();
        String targetCampaignId;
        if (req.campaignId() != null && !req.campaignId().isBlank()) {
            targetCampaignId = req.campaignId();
        } else if (previousCampaignId != null && !previousCampaignId.isBlank()) {
            targetCampaignId = previousCampaignId;
        } else {
            targetCampaignId = ensureActiveCampaign(project).getId();
        }

        msg.setProjectId(projectId);
        msg.setProspectId(req.prospectId());
        msg.setCampaignId(targetCampaignId);
        msg.setSubject(req.subject());
        msg.setBody(req.body());
        msg.setReviewState(normalizedReviewState);
        msg.setRiskReason(req.riskReason());
        outreachMessageRepository.save(msg);

        syncCampaignMessageStates(projectId, previousCampaignId);
        if (!Objects.equals(previousCampaignId, msg.getCampaignId())) syncCampaignMessageStates(projectId, msg.getCampaignId());

        recordAudit(userId, projectId, "OUTREACH_MESSAGE_SAVED");
        return project;
    }

    public Project updateOutreachMessageState(String userId, String projectId, String msgId, String reviewState) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.OUTREACH_SEND);
        if (outreachQueueIntegrity != null) {
            outreachQueueIntegrity.lockProject(projectId);
            outreachQueueIntegrity.requireMessageEditable(msgId);
        }
        OutreachMessage msg = outreachMessageRepository.findByIdAndProjectId(msgId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Outreach message not found"));
        requireMessageReviewState(reviewState);
        String normalizedReviewState = normalizeReviewState(reviewState);
        prospectRepository.findByIdAndProjectId(msg.getProspectId(), projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));
        requireCampaignReference(projectId, msg.getCampaignId());
        msg.setReviewState(normalizedReviewState);
        outreachMessageRepository.save(msg);

        syncCampaignMessageStates(projectId, msg.getCampaignId());

        recordAudit(userId, projectId, "OUTREACH_MESSAGE_STATE_CHANGED");
        return project;
    }

    public Project approveCampaign(String userId, String projectId, String campaignId) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.OUTREACH_SEND);
        Campaign c = campaignRepository.findByIdAndProjectId(campaignId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));

        Subscription sub = subscriptionRepository.findByUserId(project.getUserId()).orElse(null);
        if (sub == null
                || "free".equalsIgnoreCase(sub.getTier())
                || "builder".equalsIgnoreCase(sub.getTier())
                || !SubscriptionService.isEntitlementActive(sub)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sending outreach emails requires a Pro subscription or higher.");
        }

        if (c.getReadyProspectIds().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Campaign cannot be approved with zero approved messages.");
        }

        if (subscriptionService != null) {
            subscriptionService.consumeCredits(project.getUserId(), 1);
        }

        c.setStatus("approved");
        campaignRepository.save(c);

        addTimelineEvent(projectId, "Outreach campaign approved", "Approved campaign " + c.getName() + " with " + c.getReadyProspectIds().size() + " ready prospects.", "outreach");
        evaluateAndApplyVerdict(project);
        recordAudit(userId, projectId, "CAMPAIGN_APPROVED");
        return projectRepository.save(project);
    }

    public Project recordCampaignReplies(String userId, String projectId, String campaignId, List<ReplyReq> replies) {
        Project project = getProjectForPermission(userId, projectId, TeamPermission.PROJECT_WRITE);
        Project result = recordCampaignReplies(project, campaignId, replies, false);
        recordAudit(userId, projectId, "CAMPAIGN_REPLIES_RECORDED");
        return result;
    }

    public void recordInboundReply(String projectId, String campaignId, ReplyReq reply) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        recordCampaignReplies(project, campaignId, List.of(reply), true);
        recordAudit(null, projectId, "INBOUND_REPLY_INGESTED");
    }

    private Project recordCampaignReplies(Project project, String campaignId, List<ReplyReq> replies, boolean verifiedInbound) {
        String projectId = project.getId();
        String campaignName = "Outreach Campaign";
        if (campaignId != null && !campaignId.isBlank()) {
            Campaign campaign = campaignRepository.findByIdAndProjectId(campaignId, projectId).orElse(null);
            if (campaign == null) {
                if ("campaign-primary".equals(campaignId) || "default".equals(campaignId)) {
                    List<Campaign> existing = safeList(campaignRepository.findByProjectIdOrderByCreatedAtDesc(projectId));
                    campaign = existing.isEmpty() ? null : existing.get(0);
                } else {
                    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found");
                }
            }
            if (campaign != null && campaign.getName() != null && !campaign.getName().isBlank()) {
                campaignName = campaign.getName();
            }
        }

        for (ReplyReq reply : safeList(replies)) {
            if (reply == null || reply.label() == null || !REPLY_LABELS.contains(reply.label())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid reply label");
            }
            boolean isSimulated = Boolean.TRUE.equals(reply.simulated())
                    || "desk_research".equalsIgnoreCase(reply.provenance())
                    || "synthetic_simulation".equalsIgnoreCase(reply.provenance());
            String provenance = isSimulated
                    ? "desk_research"
                    : (reply.provenance() != null && !reply.provenance().isBlank() ? reply.provenance().trim() : "real_observed");
            int sentimentScore = reply.sentimentScore() != null
                    ? reply.sentimentScore()
                    : defaultSentimentForLabel(reply.label());
            List<String> objectionTags = reply.objectionTags() != null && !reply.objectionTags().isEmpty()
                    ? reply.objectionTags()
                    : defaultObjectionTagsForLabel(reply.label());

            String prospectContext = "";
            if (reply.prospectId() != null && !reply.prospectId().isBlank()) {
                Prospect p = prospectRepository.findByIdAndProjectId(reply.prospectId(), projectId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));
                prospectContext = " (" + p.getCompany() + ")";
                if (!isSimulated) {
                    p.setState(nextProspectStateForReply(reply.label(), p.getState(), verifiedInbound));
                    prospectRepository.save(p);
                }
            }

            boolean isNegative = "negative".equals(reply.label()) || "price_concern".equals(reply.label()) || "wrong_person".equals(reply.label()) || "timing_concern".equals(reply.label()) || "objection".equals(reply.label());
            String status = isSimulated
                    ? (isNegative ? "contradictory" : "synthetic")
                    : (verifiedInbound ? (isNegative ? "contradictory" : "verified") : "user_supplied");
            String dimension = switch (reply.label()) {
                case "price_concern" -> "willingness_to_pay";
                case "wrong_person" -> "acquisition";
                case "objection" -> "differentiation";
                case "negative" -> "customer_problem";
                default -> "demand";
            };
            String evidenceKind = (!isSimulated && ("pilot_interest".equals(reply.label()) || "interview_accepted".equals(reply.label())) && verifiedInbound)
                    ? "observed_behavior"
                    : "customer_statement";

            Instant now = Instant.now();
            Source src = new Source();
            src.setId(dev.anlyzr.common.IdGenerator.newId());
            src.setCapturedAt(now);
            src.setProjectId(projectId);
            src.setTitle("Outreach Reply: " + reply.label() + prospectContext);
            src.setType("outreach_reply");
            src.setPublisher(campaignName);
            src.setStatus(status);
            src.setKind(evidenceKind);
            src.setProvenance(provenance);
            src.setSentimentScore(sentimentScore);
            src.setObjectionTags(objectionTags);
            src.setNote((verifiedInbound ? "Authenticated inbound reply: " : "Owner-reported reply, not independently verified: ")
                    + (reply.quote() != null && !reply.quote().isBlank() ? reply.quote() : reply.label()));
            Source savedSrc = sourceRepository.save(src);
            String srcId = savedSrc != null && savedSrc.getId() != null ? savedSrc.getId() : src.getId();

            Claim cl = new Claim();
            cl.setId(dev.anlyzr.common.IdGenerator.newId());
            cl.setProjectId(projectId);
            cl.setText(reply.quote() != null && !reply.quote().isBlank()
                    ? "Customer quote" + prospectContext + ": \"" + reply.quote() + "\""
                    : "Customer reply classified as " + reply.label() + prospectContext);
            cl.setAssumptionType(dimension);
            cl.setConfidence(verifiedInbound ? 75 : 0);
            cl.setStatus(status);
            Claim savedCl = claimRepository.save(cl);
            String clId = savedCl != null && savedCl.getId() != null ? savedCl.getId() : cl.getId();

            Evidence ev = new Evidence();
            ev.setId(dev.anlyzr.common.IdGenerator.newId());
            ev.setCapturedAt(now);
            ev.setProjectId(projectId);
            ev.setClaimId(clId);
            ev.setSourceId(srcId);
            ev.setDimension(dimension);
            ev.setStatus(status);
            ev.setEvidenceKind(evidenceKind);
            ev.setProvenance(provenance);
            ev.setSentimentScore(sentimentScore);
            ev.setObjectionTags(objectionTags);
            ev.setStrength(verifiedInbound ? "medium" : "weak");
            ev.setSummary(reply.quote() != null && !reply.quote().isBlank()
                    ? (verifiedInbound ? "Quote" : "Owner-reported quote") + prospectContext + ": \"" + reply.quote() + "\""
                    : (verifiedInbound ? "Inbound signal" : "Owner-reported signal") + " (" + reply.label() + ")" + prospectContext);
            Evidence savedEv = evidenceRepository.save(ev);

            final String evidenceId = savedEv != null && savedEv.getId() != null ? savedEv.getId() : ev.getId();
            ReplyInsight ri = replyInsightRepository.findByProjectIdAndLabel(projectId, reply.label())
                    .orElseGet(() -> {
                        ReplyInsight newRi = new ReplyInsight();
                        newRi.setProjectId(projectId);
                        newRi.setLabel(reply.label());
                        return newRi;
                    });
            ri.setCount(ri.getCount() + 1);
            ri.setEvidenceId(evidenceId);
            replyInsightRepository.save(ri);
        }

        addTimelineEvent(projectId, verifiedInbound ? "Inbound reply ingested" : "Reported replies recorded",
                "Recorded " + safeList(replies).size() + (verifiedInbound ? " authenticated inbound" : " owner-reported") + " replies with provenance.", "outreach");
        evaluateAndApplyVerdict(project);
        return projectRepository.save(project);
    }

    private String nextProspectStateForReply(String label, String currentState, boolean verifiedInbound) {
        if (verifiedInbound) {
            return switch (label != null ? label : "") {
                case "positive" -> "interested";
                case "negative", "wrong_person" -> "not_interested";
                default -> "replied";
            };
        }
        return switch (label != null ? label : "") {
            case "interview_accepted" -> "interview";
            case "pilot_interest" -> "pilot";
            case "positive" -> "interested";
            case "negative", "wrong_person" -> "not_interested";
            case "price_concern", "timing_concern", "objection" -> "replied";
            default -> currentState != null ? currentState : "replied";
        };
    }

    public static int defaultSentimentForLabel(String label) {
        return switch (label != null ? label : "") {
            case "pilot_interest" -> 88;
            case "interview_accepted" -> 85;
            case "positive" -> 76;
            case "price_concern" -> 64;
            case "timing_concern" -> 46;
            case "wrong_person" -> 38;
            case "objection" -> 35;
            case "negative" -> 15;
            default -> 60;
        };
    }

    public static List<String> defaultObjectionTagsForLabel(String label) {
        return switch (label != null ? label : "") {
            case "pilot_interest" -> List.of("beta_interest");
            case "interview_accepted" -> List.of("discovery_call");
            case "price_concern" -> List.of("pricing_inquiry");
            case "negative" -> List.of("not_relevant");
            case "timing_concern" -> List.of("timing_deferral");
            case "wrong_person" -> List.of("routing_mismatch");
            case "objection" -> List.of("product_objection");
            default -> List.of("warm_interest");
        };
    }

    public void addTimelineEvent(String projectId, String label, String detail, String type) {
        if (timelineRepository == null) return;
        TimelineEvent te = new TimelineEvent();
        te.setProjectId(projectId);
        te.setLabel(label);
        te.setDetail(detail);
        te.setType(type);
        timelineRepository.save(te);
    }

    public void evaluateAndApplyVerdict(Project project) {
        if (evidenceRepository == null || experimentRepository == null || hypothesisRepository == null) return;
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

        if (result == null && replyInsightRepository != null) {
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

    private void requireMessageReviewState(String state) {
        if (state == null || !MESSAGE_REVIEW_STATES.contains(state)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid outreach message review state");
        }
    }

    private void requireCampaignReference(String projectId, String campaignId) {
        if (campaignId != null && !campaignId.isBlank()) {
            campaignRepository.findByIdAndProjectId(campaignId, projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));
        }
    }

    private void syncCampaignMessageStates(String projectId, String campaignId) {
        if (campaignId == null || campaignId.isBlank()) return;
        campaignRepository.findByIdAndProjectId(campaignId, projectId).ifPresent(campaign -> {
            campaign.getReadyProspectIds().clear();
            campaign.getNeedsReviewProspectIds().clear();
            campaign.getRejectedProspectIds().clear();
            for (OutreachMessage message : safeList(outreachMessageRepository.findByProjectIdAndCampaignId(projectId, campaignId))) {
                if ("approved".equals(message.getReviewState()) || "ready".equals(message.getReviewState())) {
                    campaign.getReadyProspectIds().add(message.getProspectId());
                } else if ("needs_review".equals(message.getReviewState())) {
                    campaign.getNeedsReviewProspectIds().add(message.getProspectId());
                } else if ("rejected".equals(message.getReviewState())) {
                    campaign.getRejectedProspectIds().add(message.getProspectId());
                }
            }
            campaignRepository.save(campaign);
        });
    }

    private Project getProjectForPermission(String userId, String projectId, TeamPermission permission) {
        if (teamAccess != null) return teamAccess.requireProject(userId, projectId, permission);
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    private void recordAudit(String userId, String projectId, String action) {
        if (audit != null) audit.record(userId, projectId, action, "PROJECT", projectId, "SUCCEEDED");
    }

    private String buildProspectDiscoveryQuery(Project project) {
        List<String> parts = new ArrayList<>();
        if (project.getIcpIndustries() != null) {
            project.getIcpIndustries().stream()
                    .filter(s -> !isBlank(s))
                    .limit(2)
                    .map(String::trim)
                    .forEach(parts::add);
        }
        if (!ProjectService.isGenericOrBlankAudience(project.getTargetCustomer(), project.getGeography())) {
            parts.add(project.getTargetCustomer().trim());
        }
        if (!ProjectService.isGenericOrBlankAudience(project.getIcpBuyerRole(), project.getGeography())) {
            parts.add(project.getIcpBuyerRole().trim());
        }
        String geo = !isBlank(project.getIcpGeography()) ? project.getIcpGeography() : project.getGeography();
        if (!isBlank(geo)) {
            parts.add(geo.trim());
        }
        if (!isBlank(project.getIcpCompanySize())) {
            parts.add(project.getIcpCompanySize().trim());
        }
        if (parts.isEmpty()) {
            String fallback = !isBlank(project.getName()) ? project.getName().trim()
                    : (!isBlank(project.getOriginalIdea()) ? project.getOriginalIdea().trim() : "B2B SaaS");
            if (fallback.length() > 80) fallback = fallback.substring(0, 80);
            parts.add(fallback);
        }
        parts.add("companies");
        String query = String.join(" ", parts);
        return query.length() > 200 ? query.substring(0, 200) : query;
    }

    private String extractCompanyName(String title, String domain) {
        if (!isBlank(title)) {
            String clean = title.trim();
            for (String sep : List.of(" | ", " - ", " — ", " : ")) {
                int idx = clean.indexOf(sep);
                if (idx > 1) {
                    clean = clean.substring(0, idx).trim();
                    break;
                }
            }
            if (!clean.isBlank()) {
                return clean.length() > 120 ? clean.substring(0, 120) : clean;
            }
        }
        return !isBlank(domain) ? domain : "Discovered Company";
    }

    private boolean isUsableHttpUrl(String url) {
        if (isBlank(url)) return false;
        try {
            URI uri = URI.create(url.trim());
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && !isBlank(uri.getHost());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private String normalizeReviewState(String state) {
        return "ready".equals(state) ? "approved" : state;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) return v.trim();
        }
        return "";
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private <T> List<T> safeList(List<T> list) {
        return list == null ? List.of() : list;
    }
}
