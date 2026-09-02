package dev.analyzr.api.project;

import dev.analyzr.api.project.ProjectDtos.*;
import dev.analyzr.common.IdGenerator;
import dev.analyzr.domain.branch.Branch;
import dev.analyzr.domain.branch.BranchRepository;
import dev.analyzr.domain.campaign.Campaign;
import dev.analyzr.domain.campaign.CampaignRepository;
import dev.analyzr.domain.evidence.*;
import dev.analyzr.domain.experiment.Experiment;
import dev.analyzr.domain.experiment.ExperimentRepository;
import dev.analyzr.domain.hypothesis.Hypothesis;
import dev.analyzr.domain.hypothesis.HypothesisRepository;
import dev.analyzr.domain.landingpage.LandingPage;
import dev.analyzr.domain.landingpage.LandingPageRepository;
import dev.analyzr.domain.landingpage.PublicCtaSubmission;
import dev.analyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.analyzr.domain.metric.BusinessMetric;
import dev.analyzr.domain.metric.BusinessMetricRepository;
import dev.analyzr.domain.outreach.OutreachMessage;
import dev.analyzr.domain.outreach.OutreachMessageRepository;
import dev.analyzr.domain.project.Project;
import dev.analyzr.domain.project.ProjectRepository;
import dev.analyzr.domain.prospect.Prospect;
import dev.analyzr.domain.prospect.ProspectRepository;
import dev.analyzr.domain.reply.ReplyInsight;
import dev.analyzr.domain.reply.ReplyInsightRepository;
import dev.analyzr.domain.subscription.Subscription;
import dev.analyzr.domain.subscription.SubscriptionRepository;
import dev.analyzr.domain.timeline.TimelineEvent;
import dev.analyzr.domain.timeline.TimelineRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class ProjectService {

    private final ProjectRepository projectRepository;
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
            SubscriptionRepository subscriptionRepository
    ) {
        this.projectRepository = projectRepository;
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
    }

    // ==========================================
    // PROJECTS & LIFECYCLE
    // ==========================================

    @Transactional(readOnly = true)
    public List<BusinessProjectDto> listProjects(String userId, boolean includeArchived) {
        List<Project> projects = includeArchived
                ? projectRepository.findByUserIdOrderByCreatedAtDesc(userId)
                : projectRepository.findByUserIdAndIsArchivedFalseOrderByCreatedAtDesc(userId);
        return safeList(projects).stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public BusinessProjectDto getProject(String userId, String projectId) {
        Project project = getProjectOrThrow(userId, projectId);
        return toDto(project);
    }

    public BusinessProjectDto createProject(String userId, ProjectDraftReq draft) {
        if (draft.idea() == null || draft.idea().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Idea is required");
        }
        if (draft.targetCustomer() == null || draft.targetCustomer().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target customer is required");
        }

        String combined = (draft.idea() + " " + draft.targetCustomer()).toLowerCase();
        if (combined.contains("invalid mock idea") || combined.contains("fail_creation")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mock research could not create enough initial context.");
        }

        Project project = new Project();
        project.setUserId(userId);
        project.setName(deriveName(draft.idea()));
        project.setOriginalIdea(draft.idea().trim());
        project.setTargetCustomer(draft.targetCustomer().trim());
        project.setBusinessCategory(draft.categoryHint() != null ? draft.categoryHint() : "b2b_saas");
        project.setStage("idea");
        project.setDecision("research_more");
        project.setRecommendedDecision("research_more");
        project.setHealth("unknown");
        project.setConfidence(35);
        project.setSynthetic(true);
        projectRepository.save(project);

        subscriptionRepository.findByUserId(userId).ifPresent(sub -> {
            sub.setCreditsRemaining(Math.max(0, sub.getCreditsRemaining() - 1));
            subscriptionRepository.save(sub);
        });

        Hypothesis mainHyp = new Hypothesis();
        mainHyp.setProjectId(project.getId());
        mainHyp.setCategory("demand");
        mainHyp.setStatement("Target customers (" + project.getTargetCustomer() + ") experience high friction with current solutions and will pay for a streamlined alternative.");
        mainHyp.setTargetCustomer(project.getTargetCustomer());
        mainHyp.setStatus("untested");
        mainHyp.setConfidence(40);
        mainHyp.setUnresolvedQuestion("What is the exact buying trigger?");
        mainHyp.setCurrent(true);
        hypothesisRepository.save(mainHyp);

        addTimelineEvent(project.getId(), "Project created", "Initial idea registered and synthetic validation model instantiated.", "project");
        evaluateAndApplyVerdict(project);

        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateProject(String userId, String projectId, UpdateProjectReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        if (req.name() != null && !req.name().isBlank()) project.setName(req.name().trim());
        if (req.originalIdea() != null && !req.originalIdea().isBlank()) project.setOriginalIdea(req.originalIdea().trim());
        if (req.targetCustomer() != null && !req.targetCustomer().isBlank()) project.setTargetCustomer(req.targetCustomer().trim());
        if (req.stage() != null && !req.stage().isBlank()) project.setStage(req.stage());

        addTimelineEvent(projectId, "Project details updated", "Updated project metadata.", "project");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto archiveProject(String userId, String projectId) {
        Project project = getProjectOrThrow(userId, projectId);
        project.setArchived(true);
        project.setArchivedAt(Instant.now());
        project.setStage("archived");
        addTimelineEvent(projectId, "Project archived", "Project archived and removed from active decision loop.", "project");
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto restoreProject(String userId, String projectId) {
        Project project = getProjectOrThrow(userId, projectId);
        project.setArchived(false);
        project.setArchivedAt(null);
        project.setStage("idea");
        addTimelineEvent(projectId, "Project restored", "Project restored to active workspace.", "project");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public void deleteProject(String userId, String projectId) {
        Project project = getProjectOrThrow(userId, projectId);
        projectRepository.delete(project);
    }

    // ==========================================
    // HYPOTHESES
    // ==========================================

    public BusinessProjectDto createHypothesis(String userId, String projectId, CreateHypothesisReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        Hypothesis h = new Hypothesis();
        h.setProjectId(projectId);
        h.setCategory(req.category() != null ? req.category() : "demand");
        h.setStatement(req.statement());
        h.setTargetCustomer(req.targetCustomer() != null ? req.targetCustomer() : project.getTargetCustomer());
        h.setUnresolvedQuestion(req.unresolvedQuestion() != null ? req.unresolvedQuestion() : "");
        h.setStatus(req.initialStatus() != null ? req.initialStatus() : "untested");
        h.setConfidence(30);
        hypothesisRepository.save(h);

        addTimelineEvent(projectId, "Hypothesis added", "Created hypothesis in category: " + h.getCategory(), "research");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateHypothesis(String userId, String projectId, String hypId, UpdateHypothesisReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        if (req.category() != null) h.setCategory(req.category());
        if (req.statement() != null) h.setStatement(req.statement());
        if (req.targetCustomer() != null) h.setTargetCustomer(req.targetCustomer());
        if (req.unresolvedQuestion() != null) h.setUnresolvedQuestion(req.unresolvedQuestion());
        if (req.status() != null) h.setStatus(req.status());
        hypothesisRepository.save(h);

        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto setCurrentHypothesis(String userId, String projectId, String hypId) {
        Project project = getProjectOrThrow(userId, projectId);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        hypothesisRepository.clearCurrentForProject(projectId);
        h.setCurrent(true);
        hypothesisRepository.save(h);

        addTimelineEvent(projectId, "Active hypothesis changed", "Primary hypothesis set to: " + h.getStatement(), "research");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateHypothesisStatus(String userId, String projectId, String hypId, String status) {
        Project project = getProjectOrThrow(userId, projectId);
        Hypothesis h = hypothesisRepository.findByIdAndProjectId(hypId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Hypothesis not found"));
        h.setStatus(status);
        hypothesisRepository.save(h);

        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // DECISION & PROVENANCE
    // ==========================================

    public BusinessProjectDto recordDecision(String userId, String projectId, RecordDecisionReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        project.setUserDecision(req.decision());
        project.setUserVerdictReason(req.reason());
        project.setUserStrongestSupport(req.strongestSupport() != null ? req.strongestSupport() : "");
        project.setUserStrongestContradiction(req.strongestContradiction() != null ? req.strongestContradiction() : "");
        project.setUserBiggestUnknown(req.biggestUnknown() != null ? req.biggestUnknown() : "");
        project.setUserNextRecommendedAction(req.nextRecommendedAction() != null ? req.nextRecommendedAction() : "");

        project.setDecision(req.decision());

        addTimelineEvent(projectId, "Founder decision recorded", "Explicit decision recorded: " + req.decision() + " (" + req.reason() + ")", "decision");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // RESEARCH & EVIDENCE
    // ==========================================

    public BusinessProjectDto runResearch(String userId, String projectId) {
        // This legacy endpoint used to persist invented claims as if they were
        // research.  The durable validation-run workflow replaces it; refusing
        // the request is safer than manufacturing evidence while it is unavailable.
        getProjectOrThrow(userId, projectId);
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Research runs require a configured validation provider. Start a validation run instead.");
    }

    public BusinessProjectDto addEvidence(String userId, String projectId, AddEvidenceReq req) {
        Project project = getProjectOrThrow(userId, projectId);

        Source s = new Source();
        s.setProjectId(projectId);
        s.setTitle(req.sourceTitle());
        s.setType(req.sourceType());
        s.setPublisher(req.sourcePublisher());
        s.setUrl(req.sourceUrl());
        s.setStatus(req.status());
        s.setNote("User supplied evidence source.");
        sourceRepository.save(s);

        Claim c = new Claim();
        c.setProjectId(projectId);
        c.setText(req.claimText());
        c.setAssumptionType(req.dimension());
        c.setConfidence(70);
        c.setStatus(req.status());
        claimRepository.save(c);

        Evidence e = new Evidence();
        e.setProjectId(projectId);
        e.setClaimId(c.getId());
        e.setSourceId(s.getId());
        e.setSummary(req.summary());
        e.setStatus(req.status());
        e.setStrength(req.strength());
        e.setDimension(req.dimension());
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
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto attachEvidenceToHypothesis(String userId, String projectId, String hypId, String evId, String relationship) {
        Project project = getProjectOrThrow(userId, projectId);
        if (!linkRepository.existsByHypothesisIdAndEvidenceId(hypId, evId)) {
            HypothesisEvidenceLink link = new HypothesisEvidenceLink();
            link.setHypothesisId(hypId);
            link.setEvidenceId(evId);
            link.setRelationship(relationship != null ? relationship : "supports");
            linkRepository.save(link);
        }
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // EXPERIMENTS
    // ==========================================

    public BusinessProjectDto createExperiment(String userId, String projectId, CreateExperimentReq req) {
        Project project = getProjectOrThrow(userId, projectId);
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
        experimentRepository.save(exp);

        addTimelineEvent(projectId, "Experiment created", "Created experiment: " + exp.getType(), "experiment");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto updateExperiment(String userId, String projectId, String expId, UpdateExperimentReq updates) {
        Project project = getProjectOrThrow(userId, projectId);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        if ("complete".equals(exp.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot update completed experiment parameter details.");
        }

        if (updates.hypothesis() != null) exp.setHypothesis(updates.hypothesis());
        if (updates.method() != null) exp.setMethod(updates.method());
        if (updates.audience() != null) exp.setAudience(updates.audience());
        if (updates.expectedOutcome() != null) exp.setExpectedOutcome(updates.expectedOutcome());
        if (updates.targetMetricLabel() != null) exp.setTargetMetricLabel(updates.targetMetricLabel());
        if (updates.targetMetricValue() != null) exp.setTargetMetricValue(updates.targetMetricValue());

        experimentRepository.save(exp);
        return toDto(project);
    }

    public BusinessProjectDto updateExperimentStatus(String userId, String projectId, String expId, String newStatus) {
        Project project = getProjectOrThrow(userId, projectId);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        String currentStatus = exp.getStatus();
        if (!isValidExperimentTransition(currentStatus, newStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Illegal experiment status transition from " + currentStatus + " to " + newStatus);
        }

        exp.setStatus(newStatus);
        if ("running".equals(newStatus) && exp.getStartDate() == null) {
            exp.setStartDate(Instant.now());
        }
        experimentRepository.save(exp);

        addTimelineEvent(projectId, "Experiment status changed", "Experiment " + expId + " moved to " + newStatus, "experiment");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto duplicateExperiment(String userId, String projectId, String expId) {
        Project project = getProjectOrThrow(userId, projectId);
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
        experimentRepository.save(copy);

        addTimelineEvent(projectId, "Experiment duplicated", "Duplicated experiment " + source.getType(), "experiment");
        return toDto(project);
    }

    public BusinessProjectDto recordExperimentResult(String userId, String projectId, String expId, RecordExperimentReq payload) {
        Project project = getProjectOrThrow(userId, projectId);
        Experiment exp = experimentRepository.findByIdAndProjectId(expId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Experiment not found"));

        if ("complete".equals(exp.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Completed experiment provenance is immutable.");
        }

        exp.setActualOutcome(payload.actualOutcome());
        exp.setInterpretation(payload.interpretation());
        exp.setStatus(payload.status() != null ? payload.status() : "complete");

        if (payload.generatedClaimText() != null && !payload.generatedClaimText().isBlank()) {
            Source s = new Source();
            s.setProjectId(projectId);
            s.setTitle("Experiment Result: " + exp.getType());
            s.setType("analytics_event");
            s.setStatus("verified");
            sourceRepository.save(s);

            Claim c = new Claim();
            c.setProjectId(projectId);
            c.setText(payload.generatedClaimText());
            c.setAssumptionType(payload.dimension() != null ? payload.dimension() : "demand");
            c.setConfidence(85);
            c.setStatus("verified");
            claimRepository.save(c);

            Evidence e = new Evidence();
            e.setProjectId(projectId);
            e.setClaimId(c.getId());
            e.setSourceId(s.getId());
            e.setSummary("Experiment outcome: " + payload.actualOutcome());
            e.setStatus("verified");
            e.setStrength(payload.evidenceStrength() != null ? payload.evidenceStrength() : "strong");
            e.setDimension(payload.dimension() != null ? payload.dimension() : "demand");
            evidenceRepository.save(e);

            exp.getEvidenceGenerated().add(e.getId());
        }

        experimentRepository.save(exp);
        addTimelineEvent(projectId, "Experiment result recorded", "Recorded result for " + exp.getType() + ": " + payload.actualOutcome(), "experiment");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // BRANCHES
    // ==========================================

    public BusinessProjectDto createBranch(String userId, String projectId, CreateBranchReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        Branch b = new Branch();
        b.setProjectId(projectId);
        b.setParentBranchId(req.parentBranchId());
        b.setName(req.name());
        b.setReason(req.reason());
        b.setAssumptionsChanged(req.assumptionsChanged() != null ? req.assumptionsChanged() : List.of());
        b.setChangedTargetCustomer(req.changedTargetCustomer());
        b.setChangedValueProp(req.changedValueProposition());
        b.setUnresolvedQuestion(req.unresolvedQuestion());
        b.setIntendedExperiment(req.intendedExperiment());
        b.setStatus("active");
        b.setConfidence(40);
        branchRepository.save(b);

        addTimelineEvent(projectId, "Strategic branch created", "Created branch: " + b.getName(), "branch");
        return toDto(project);
    }

    public BusinessProjectDto updateBranch(String userId, String projectId, String bId, UpdateBranchReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        if (req.name() != null) b.setName(req.name());
        if (req.reason() != null) b.setReason(req.reason());
        if (req.assumptionsChanged() != null) b.setAssumptionsChanged(req.assumptionsChanged());
        if (req.changedTargetCustomer() != null) b.setChangedTargetCustomer(req.changedTargetCustomer());
        if (req.changedValueProposition() != null) b.setChangedValueProp(req.changedValueProposition());
        if (req.unresolvedQuestion() != null) b.setUnresolvedQuestion(req.unresolvedQuestion());
        if (req.intendedExperiment() != null) b.setIntendedExperiment(req.intendedExperiment());
        branchRepository.save(b);

        return toDto(project);
    }

    public BusinessProjectDto updateBranchStatus(String userId, String projectId, String bId, String status) {
        Project project = getProjectOrThrow(userId, projectId);
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        b.setStatus(status);
        branchRepository.save(b);

        addTimelineEvent(projectId, "Branch status changed", "Branch " + b.getName() + " set to " + status, "branch");
        return toDto(project);
    }

    public BusinessProjectDto promoteBranch(String userId, String projectId, String bId) {
        Project project = getProjectOrThrow(userId, projectId);
        Branch b = branchRepository.findByIdAndProjectId(bId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));

        b.setStatus("promoted");
        branchRepository.save(b);

        if (b.getChangedTargetCustomer() != null && !b.getChangedTargetCustomer().isBlank()) {
            project.setTargetCustomer(b.getChangedTargetCustomer());
        }

        addTimelineEvent(projectId, "Branch promoted", "Promoted branch " + b.getName() + " to main project direction.", "branch");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // PROSPECTS & OUTREACH
    // ==========================================

    public BusinessProjectDto updateProspectState(String userId, String projectId, String pId, String state, String verificationState) {
        Project project = getProjectOrThrow(userId, projectId);
        Prospect p = prospectRepository.findByIdAndProjectId(pId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Prospect not found"));
        p.setState(state);
        if (verificationState != null) p.setVerificationState(verificationState);
        prospectRepository.save(p);

        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto bulkUpdateProspects(String userId, String projectId, BulkUpdateProspectsReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        List<Prospect> prospects = safeList(prospectRepository.findByIdInAndProjectId(req.prospectIds(), projectId));

        for (Prospect p : prospects) {
            if ("approve".equals(req.action())) p.setState("approved");
            else if ("reject".equals(req.action())) p.setState("rejected");
            else if ("needs_review".equals(req.action())) p.setState("needs_review");
        }
        prospectRepository.saveAll(prospects);

        return toDto(project);
    }

    public BusinessProjectDto saveOutreachMessage(String userId, String projectId, SaveOutreachMessageReq req) {
        Project project = getProjectOrThrow(userId, projectId);
        OutreachMessage msg;
        if (req.id() != null && !req.id().isBlank()) {
            msg = outreachMessageRepository.findByIdAndProjectId(req.id(), projectId)
                    .orElse(new OutreachMessage());
        } else {
            msg = new OutreachMessage();
        }

        msg.setProjectId(projectId);
        msg.setProspectId(req.prospectId());
        msg.setCampaignId(req.campaignId());
        msg.setSubject(req.subject());
        msg.setBody(req.body());
        msg.setReviewState(req.reviewState());
        msg.setRiskReason(req.riskReason());
        outreachMessageRepository.save(msg);

        if (req.campaignId() != null && !req.campaignId().isBlank()) {
            campaignRepository.findByIdAndProjectId(req.campaignId(), projectId).ifPresent(c -> {
                if ("approved".equals(req.reviewState()) || "ready".equals(req.reviewState())) {
                    c.getReadyProspectIds().add(req.prospectId());
                    c.getNeedsReviewProspectIds().remove(req.prospectId());
                    c.getRejectedProspectIds().remove(req.prospectId());
                } else if ("needs_review".equals(req.reviewState())) {
                    c.getNeedsReviewProspectIds().add(req.prospectId());
                    c.getReadyProspectIds().remove(req.prospectId());
                } else if ("rejected".equals(req.reviewState())) {
                    c.getRejectedProspectIds().add(req.prospectId());
                    c.getReadyProspectIds().remove(req.prospectId());
                }
                campaignRepository.save(c);
            });
        }

        return toDto(project);
    }

    public BusinessProjectDto updateOutreachMessageState(String userId, String projectId, String msgId, String reviewState) {
        Project project = getProjectOrThrow(userId, projectId);
        OutreachMessage msg = outreachMessageRepository.findByIdAndProjectId(msgId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Outreach message not found"));
        msg.setReviewState(reviewState);
        outreachMessageRepository.save(msg);

        if (msg.getCampaignId() != null) {
            campaignRepository.findByIdAndProjectId(msg.getCampaignId(), projectId).ifPresent(c -> {
                if ("approved".equals(reviewState) || "ready".equals(reviewState)) {
                    c.getReadyProspectIds().add(msg.getProspectId());
                    c.getNeedsReviewProspectIds().remove(msg.getProspectId());
                } else if ("rejected".equals(reviewState)) {
                    c.getRejectedProspectIds().add(msg.getProspectId());
                    c.getReadyProspectIds().remove(msg.getProspectId());
                }
                campaignRepository.save(c);
            });
        }

        return toDto(project);
    }

    public BusinessProjectDto approveCampaign(String userId, String projectId, String campaignId) {
        Project project = getProjectOrThrow(userId, projectId);
        Campaign c = campaignRepository.findByIdAndProjectId(campaignId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Campaign not found"));

        if (c.getReadyProspectIds().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Campaign cannot be approved with zero approved messages.");
        }

        c.setStatus("approved");
        campaignRepository.save(c);

        addTimelineEvent(projectId, "Outreach campaign approved", "Approved campaign " + c.getName() + " with " + c.getReadyProspectIds().size() + " ready prospects.", "outreach");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto recordCampaignReplies(String userId, String projectId, String campaignId, List<ReplyReq> replies) {
        Project project = getProjectOrThrow(userId, projectId);

        for (ReplyReq reply : safeList(replies)) {
            if (reply.prospectId() != null && !reply.prospectId().isBlank()) {
                prospectRepository.findByIdAndProjectId(reply.prospectId(), projectId).ifPresent(p -> {
                    if ("positive".equals(reply.label()) || "interview_accepted".equals(reply.label()) || "pilot_interest".equals(reply.label())) {
                        p.setState("replied");
                    } else if ("negative".equals(reply.label())) {
                        p.setState("not_interested");
                    }
                    prospectRepository.save(p);
                });
            }

            ReplyInsight ri = replyInsightRepository.findByProjectIdAndLabel(projectId, reply.label())
                    .orElseGet(() -> {
                        ReplyInsight newRi = new ReplyInsight();
                        newRi.setProjectId(projectId);
                        newRi.setLabel(reply.label());
                        return newRi;
                    });
            ri.setCount(ri.getCount() + 1);
            replyInsightRepository.save(ri);
        }

        addTimelineEvent(projectId, "Outreach replies ingested", "Ingested customer replies.", "outreach");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // LANDING PAGES & PUBLIC SERVICE
    // ==========================================

    public BusinessProjectDto updateLandingPage(String userId, String projectId, String pageId, LandingPageDto updates) {
        Project project = getProjectOrThrow(userId, projectId);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        if (updates.headline() != null) page.setHeadline(updates.headline());
        if (updates.subheadline() != null) page.setSubheadline(updates.subheadline());
        if (updates.valueProposition() != null) page.setValueProposition(updates.valueProposition());
        if (updates.cta() != null) page.setCta(updates.cta());
        if (updates.pricingSignal() != null) page.setPricingSignal(updates.pricingSignal());

        landingPageRepository.save(page);
        return toDto(project);
    }

    public BusinessProjectDto publishLandingPage(String userId, String projectId, String pageId) {
        Project project = getProjectOrThrow(userId, projectId);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        if (page.getSlug() == null || page.getSlug().isBlank()) {
            page.setSlug(IdGenerator.newId("v"));
        }
        page.setState("published_mock");
        page.setPublishedAt(Instant.now());
        landingPageRepository.save(page);

        addTimelineEvent(projectId, "Validation landing page published", "Published landing page at /v/" + page.getSlug(), "experiment");
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    public BusinessProjectDto recordLandingPageMetrics(String userId, String projectId, String pageId, LandingMetricsReq metrics) {
        Project project = getProjectOrThrow(userId, projectId);
        LandingPage page = landingPageRepository.findByIdAndProjectId(pageId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found"));

        page.setVisitorCount(page.getVisitorCount() + metrics.visitors());
        page.setSignupCount(page.getSignupCount() + metrics.signups());
        landingPageRepository.save(page);

        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    @Transactional(readOnly = true)
    public PublicValidationPageDto getPublicPageBySlug(String slug) {
        LandingPage page = landingPageRepository.findBySlug(slug)
                .orElse(null);
        if (page == null) return null;

        Project project = projectRepository.findById(page.getProjectId()).orElse(null);
        if (project == null) return null;

        return new PublicValidationPageDto(
                toLandingPageDto(page),
                project.getName(),
                project.getTargetCustomer()
        );
    }

    public void recordPublicPageView(String slug) {
        landingPageRepository.findBySlug(slug).ifPresent(p -> {
            p.setVisitorCount(p.getVisitorCount() + 1);
            landingPageRepository.save(p);
        });
    }

    public void recordPublicCtaSubmission(String slug, String email, String name, String action, String notes) {
        landingPageRepository.findBySlug(slug).ifPresent(p -> {
            p.setCtaClickCount(p.getCtaClickCount() + 1);
            if (email != null && !email.isBlank()) {
                p.setSignupCount(p.getSignupCount() + 1);
            }
            landingPageRepository.save(p);

            PublicCtaSubmission sub = new PublicCtaSubmission();
            sub.setPageId(p.getId());
            sub.setEmail(email);
            sub.setName(name);
            sub.setAction(action);
            sub.setNotes(notes);
            ctaSubmissionRepository.save(sub);
        });
    }

    // ==========================================
    // ICP & CATEGORY
    // ==========================================

    public BusinessProjectDto updateValidationCategory(String userId, String projectId, String category) {
        Project project = getProjectOrThrow(userId, projectId);
        project.setBusinessCategory(category);
        evaluateAndApplyVerdict(project);
        return toDto(projectRepository.save(project));
    }

    // ==========================================
    // METRICS & MARKETING ITERATIONS
    // ==========================================

    public BusinessProjectDto recordMetric(String userId, String projectId, RecordMetricReq req) {
        Project project = getProjectOrThrow(userId, projectId);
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

        return toDto(project);
    }

    public BusinessProjectDto deleteMetric(String userId, String projectId, String label) {
        Project project = getProjectOrThrow(userId, projectId);
        metricRepository.deleteByProjectIdAndLabel(projectId, label);
        return toDto(project);
    }

    // ==========================================
    // VERDICT ENGINE
    // ==========================================

    private void evaluateAndApplyVerdict(Project project) {
        List<Evidence> evidenceList = safeList(evidenceRepository.findByProjectId(project.getId()));
        List<Experiment> expList = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(project.getId()));

        int verifiedCount = 0;
        int contradictoryCount = 0;
        for (Evidence e : evidenceList) {
            if ("verified".equals(e.getStatus())) verifiedCount++;
            else if ("contradictory".equals(e.getStatus())) contradictoryCount++;
        }

        long completedExps = expList.stream().filter(ex -> "complete".equals(ex.getStatus())).count();

        int score = 35 + (verifiedCount * 12) - (contradictoryCount * 15) + ((int) completedExps * 10);
        int confidence = Math.max(10, Math.min(95, score));
        project.setConfidence(confidence);

        String health;
        if (confidence >= 70) health = "strong";
        else if (confidence >= 50) health = "promising";
        else if (confidence >= 30) health = "weak";
        else health = "unknown";
        project.setHealth(health);

        String recDecision;
        String recReason;
        if (confidence >= 75) {
            recDecision = "build";
            recReason = "Strong evidence backing problem urgency and demand signals. Proceed to build MVP.";
        } else if (confidence >= 55) {
            recDecision = "test_demand";
            recReason = "Promising demand signals; recommend running outbound or waitlist experiments to confirm willingness to pay.";
        } else if (contradictoryCount > verifiedCount) {
            recDecision = "pivot";
            recReason = "Multiple contradictory signals detected. Consider pivoting target customer or value proposition.";
        } else {
            recDecision = "research_more";
            recReason = "Insufficient evidence to validate core hypotheses. Gather customer interview or market data.";
        }

        project.setRecommendedDecision(recDecision);
        project.setVerdictReason(recReason);
        project.setStrongestSupport("Found " + verifiedCount + " verified evidence items across demand and customer problem dimensions.");
        project.setStrongestContradiction(contradictoryCount > 0 ? "Detected " + contradictoryCount + " contradictory signals." : "No critical contradictions recorded.");
        project.setBiggestUnknown("Conversion rate on primary landing page or outbound cold response rate.");
        project.setNextRecommendedAction("Run structured experiment targeting primary hypothesis.");

        if (project.getUserDecision() != null && !project.getUserDecision().isBlank()) {
            project.setDecision(project.getUserDecision());
        } else {
            project.setDecision(recDecision);
        }
    }

    private Project getProjectOrThrow(String userId, String projectId) {
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    private void addTimelineEvent(String projectId, String label, String detail, String type) {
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
        return list != null ? list : Collections.emptyList();
    }

    private BusinessProjectDto toDto(Project p) {
        List<Hypothesis> hypList = safeList(hypothesisRepository.findByProjectIdOrderByCreatedAtAsc(p.getId()));
        Hypothesis currentHyp = hypList.stream().filter(Hypothesis::isCurrent).findFirst()
                .orElse(hypList.isEmpty() ? null : hypList.get(0));

        List<Source> sources = safeList(sourceRepository.findByProjectIdOrderByCapturedAtDesc(p.getId()));
        List<Claim> claims = safeList(claimRepository.findByProjectId(p.getId()));
        List<Evidence> evidenceList = safeList(evidenceRepository.findByProjectIdOrderByCapturedAtDesc(p.getId()));
        List<Experiment> experiments = safeList(experimentRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<LandingPage> landingPages = safeList(landingPageRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<Prospect> prospects = safeList(prospectRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<OutreachMessage> messages = safeList(outreachMessageRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<Campaign> campaigns = safeList(campaignRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<Branch> branches = safeList(branchRepository.findByProjectIdOrderByCreatedAtDesc(p.getId()));
        List<BusinessMetric> metrics = safeList(metricRepository.findByProjectIdOrderByLabelAsc(p.getId()));
        List<TimelineEvent> timeline = safeList(timelineRepository.findByProjectIdOrderByTimestampDesc(p.getId()));
        List<ReplyInsight> replyInsights = safeList(replyInsightRepository.findByProjectId(p.getId()));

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
                "B2B SaaS Validation Strategy",
                "Direct outbound qualification + discovery calls",
                List.of("Customer Interviews", "Cold Email Campaign", "Landing Page Waitlist")
        );

        MarketAnalysisDto market = new MarketAnalysisDto(
                "Growing market segment with strong problem urgency.",
                "growing",
                "up",
                List.of("Search volume +45% YoY", "Increasing regulatory focus"),
                List.of("Incumbent bundle risk"),
                78,
                List.of("Exact willingness to pay threshold")
        );

        CustomerAnalysisDto customer = new CustomerAnalysisDto(
                p.getTargetCustomer(),
                List.of("Manual spreadsheet tracking", "Lack of audit trail"),
                List.of("Excel", "In-house scripts"),
                "high",
                "VP Operations",
                "Operations Associate",
                "$299 - $999/mo",
                List.of("Audit failure", "Team scaling past 10 users"),
                List.of("Security compliance certification")
        );

        EconomicsDto economics = new EconomicsDto(
                List.of("$499/mo base tier", "$999/mo team tier"),
                "$1,200",
                "$12,000",
                "82%",
                "3.5 months",
                "$45/mo",
                List.of("Pilot budget available")
        );

        return new BusinessProjectDto(
                p.getId(),
                p.getName(),
                p.getOriginalIdea(),
                p.getTargetCustomer(),
                currentHyp != null ? toHypothesisDto(currentHyp) : null,
                hypList.stream().map(this::toHypothesisDto).toList(),
                p.getStage(),
                p.getDecision(),
                p.getUserDecision() != null ? userProv : sysProv,
                p.getRecommendedDecision(),
                sysProv,
                p.getUserDecision(),
                userProv,
                p.getConfidence(),
                List.of(new EvidenceScoreDto("demand", 75, List.of(), "High demand signal")),
                p.getHealth(),
                route,
                market,
                customer,
                List.of(),
                List.of(),
                economics,
                claims.stream().map(this::toClaimDto).toList(),
                evidenceList.stream().map(this::toEvidenceDto).toList(),
                sources.stream().map(this::toSourceDto).toList(),
                experiments.stream().map(this::toExperimentDto).toList(),
                landingPages.stream().map(this::toLandingPageDto).toList(),
                null,
                prospects.stream().map(this::toProspectDto).toList(),
                messages.stream().map(this::toOutreachMessageDto).toList(),
                campaigns.stream().map(this::toCampaignDto).toList(),
                replyInsights.stream().map(this::toReplyInsightDto).toList(),
                branches.stream().map(this::toBranchDto).toList(),
                List.of(),
                List.of(),
                metrics.stream().map(m -> new MetricDto(m.getLabel(), m.getValue(), m.getState())).toList(),
                timeline.stream().map(t -> new TimelineEventDto(t.getId(), t.getProjectId(), t.getTimestamp().toString(), t.getLabel(), t.getDetail(), t.getType())).toList(),
                p.getUpdatedAt() != null ? p.getUpdatedAt().toString() : Instant.now().toString(),
                p.isArchived(),
                p.getArchivedAt() != null ? p.getArchivedAt().toString() : null,
                p.isSynthetic()
        );
    }

    private HypothesisDto toHypothesisDto(Hypothesis h) {
        List<HypothesisEvidenceLink> links = safeList(linkRepository.findByHypothesisId(h.getId()));
        List<String> supporting = links.stream().filter(l -> "supports".equals(l.getRelationship())).map(HypothesisEvidenceLink::getEvidenceId).toList();
        List<String> contradicting = links.stream().filter(l -> "contradicts".equals(l.getRelationship())).map(HypothesisEvidenceLink::getEvidenceId).toList();

        return new HypothesisDto(
                h.getId(),
                h.getProjectId(),
                h.getCategory(),
                h.getStatement(),
                h.getTargetCustomer(),
                h.getStatus(),
                h.getConfidence(),
                supporting,
                contradicting,
                List.of(),
                h.getUnresolvedQuestion(),
                h.getChangedFromParent(),
                h.getCreatedAt() != null ? h.getCreatedAt().toString() : Instant.now().toString(),
                h.getUpdatedAt() != null ? h.getUpdatedAt().toString() : Instant.now().toString()
        );
    }

    private ClaimDto toClaimDto(Claim c) {
        return new ClaimDto(c.getId(), c.getProjectId(), c.getText(), c.getAssumptionType(), c.getConfidence(), c.getStatus(), List.of());
    }

    private EvidenceDto toEvidenceDto(Evidence e) {
        return new EvidenceDto(e.getId(), e.getProjectId(), e.getClaimId(), e.getSummary(), e.getSourceId(), e.getStatus(), e.getStrength(), e.getDimension(), e.getCapturedAt().toString());
    }

    private SourceDto toSourceDto(Source s) {
        return new SourceDto(s.getId(), s.getProjectId(), s.getTitle(), s.getType(), s.getPublisher(), s.getUrl(), s.getStatus(), s.getNote(), s.getCapturedAt().toString());
    }

    private ExperimentDto toExperimentDto(Experiment ex) {
        return new ExperimentDto(
                ex.getId(),
                ex.getProjectId(),
                ex.getType(),
                ex.getStatus(),
                ex.getHypothesis(),
                ex.getMethod(),
                ex.getAudience(),
                ex.getExpectedOutcome(),
                ex.getActualOutcome(),
                ex.getStartDate() != null ? ex.getStartDate().toString() : null,
                List.of(),
                safeList(ex.getEvidenceGenerated()),
                ex.getInterpretation(),
                null
        );
    }

    private LandingPageDto toLandingPageDto(LandingPage lp) {
        return new LandingPageDto(
                lp.getId(),
                lp.getProjectId(),
                lp.getSlug(),
                lp.getHypothesisId(),
                lp.getHypothesis(),
                lp.getAudience(),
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
                lp.getPublishedAt() != null ? lp.getPublishedAt().toString() : null
        );
    }

    private ProspectDto toProspectDto(Prospect p) {
        return new ProspectDto(
                p.getId(),
                p.getProjectId(),
                p.getCompany(),
                p.getWebsite(),
                p.getIndustry(),
                p.getLocation(),
                p.getEmployeeCount(),
                p.getFitScore(),
                p.getReasonForFit(),
                p.getProbablePain(),
                p.getSuggestedBuyer(),
                List.of(),
                p.getState(),
                p.getVerificationState()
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
                b.getCreatedAt() != null ? b.getCreatedAt().toString() : Instant.now().toString()
        );
    }
}
