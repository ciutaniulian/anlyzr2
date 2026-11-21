package dev.anlyzr.api.project;

import dev.anlyzr.api.outreach.CampaignDispatcherService;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;
    private final ProjectOutreachService projectOutreachService;
    private final CampaignDispatcherService campaignDispatcherService;
    private final AutonomousValidationService autonomousValidationService;

    public ProjectController(ProjectService projectService,
                              ProjectOutreachService projectOutreachService,
                              CampaignDispatcherService campaignDispatcherService,
                              AutonomousValidationService autonomousValidationService) {
        this.projectService = projectService;
        this.projectOutreachService = projectOutreachService;
        this.campaignDispatcherService = campaignDispatcherService;
        this.autonomousValidationService = autonomousValidationService;
    }


    // Projects & Lifecycle
    @GetMapping
    public ResponseEntity<List<BusinessProjectDto>> listProjects(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(name = "includeArchived", defaultValue = "false") boolean includeArchived,
            @RequestParam(name = "page", required = false) Integer page,
            @RequestParam(name = "size", required = false) Integer size
    ) {
        if (page == null && size == null) {
            return ResponseEntity.ok(projectService.listProjects(user.userId(), includeArchived));
        }
        return ResponseEntity.ok(projectService.listProjects(user.userId(), includeArchived, page, size));
    }

    @PostMapping
    public ResponseEntity<BusinessProjectDto> createProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody ProjectDraftReq draft
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.createProject(user.userId(), draft));
    }

    @GetMapping("/{id}")
    public ResponseEntity<BusinessProjectDto> getProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id
    ) {
        return ResponseEntity.ok(projectService.getProject(user.userId(), id));
    }

    @PostMapping("/{id}/autonomous/start")
    public ResponseEntity<BusinessProjectDto> startAutonomousValidation(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody StartAutonomousReq req
    ) {
        autonomousValidationService.start(user.userId(), id, req.goal(), req.maxIterations(), req.constraints());
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(projectService.getProject(user.userId(), id));
    }

    @PostMapping("/{id}/marketing-iterations")
    public ResponseEntity<BusinessProjectDto> createMarketingIteration(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody CreateMarketingIterationReq req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.createMarketingIteration(user.userId(), id, req));
    }

    @PostMapping("/{id}/reply-synthesis")
    public ResponseEntity<BusinessProjectDto> synthesizeReplies(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable("id") String id) {
        return ResponseEntity.ok(projectService.synthesizeReplies(user.userId(), id));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<BusinessProjectDto> updateProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody UpdateProjectReq req
    ) {
        return ResponseEntity.ok(projectService.updateProject(user.userId(), id, req));
    }

    @PostMapping("/{id}/archive")
    public ResponseEntity<BusinessProjectDto> archiveProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id
    ) {
        return ResponseEntity.ok(projectService.archiveProject(user.userId(), id));
    }

    @PostMapping("/{id}/restore")
    public ResponseEntity<BusinessProjectDto> restoreProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id
    ) {
        return ResponseEntity.ok(projectService.restoreProject(user.userId(), id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Boolean>> deleteProject(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id
    ) {
        projectService.deleteProject(user.userId(), id);
        return ResponseEntity.ok(Map.of("success", true));
    }

    // Hypotheses
    @PostMapping("/{id}/hypotheses")
    public ResponseEntity<BusinessProjectDto> createHypothesis(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody CreateHypothesisReq req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.createHypothesis(user.userId(), id, req));
    }

    @PatchMapping("/{id}/hypotheses/{hypId}")
    public ResponseEntity<BusinessProjectDto> updateHypothesis(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("hypId") String hypId,
            @Valid @RequestBody UpdateHypothesisReq req
    ) {
        return ResponseEntity.ok(projectService.updateHypothesis(user.userId(), id, hypId, req));
    }

    @PostMapping("/{id}/hypotheses/{hypId}/set-current")
    public ResponseEntity<BusinessProjectDto> setCurrentHypothesis(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("hypId") String hypId
    ) {
        return ResponseEntity.ok(projectService.setCurrentHypothesis(user.userId(), id, hypId));
    }

    @PatchMapping("/{id}/hypotheses/{hypId}/status")
    public ResponseEntity<BusinessProjectDto> updateHypothesisStatus(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("hypId") String hypId,
            @Valid @RequestBody UpdateStatusReq body
    ) {
        return ResponseEntity.ok(projectService.updateHypothesisStatus(user.userId(), id, hypId, body.status()));
    }

    // Decision
    @PostMapping("/{id}/decision")
    public ResponseEntity<BusinessProjectDto> recordDecision(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody RecordDecisionReq req
    ) {
        return ResponseEntity.ok(projectService.recordDecision(user.userId(), id, req));
    }

    // Evidence & Research
    @PostMapping("/{id}/research")
    public ResponseEntity<BusinessProjectDto> runResearch(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) dev.anlyzr.api.project.dto.ResearchRequestDto req
    ) {
        return ResponseEntity.ok(projectService.runResearch(user.userId(), id, req));
    }

    @PostMapping("/{id}/evidence")
    public ResponseEntity<BusinessProjectDto> addEvidence(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody AddEvidenceReq req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.addEvidence(user.userId(), id, req));
    }

    @PostMapping("/{id}/evidence/{evId}/attach")
    public ResponseEntity<BusinessProjectDto> attachEvidence(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("evId") String evId,
            @Valid @RequestBody AttachEvidenceReq body
    ) {
        return ResponseEntity.ok(projectService.attachEvidenceToHypothesis(user.userId(), id, body.hypothesisId(), evId, body.relationship()));
    }

    // Experiments
    @PostMapping("/{id}/experiments")
    public ResponseEntity<BusinessProjectDto> createExperiment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody CreateExperimentReq req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.createExperiment(user.userId(), id, req));
    }

    @PatchMapping("/{id}/experiments/{expId}")
    public ResponseEntity<BusinessProjectDto> updateExperiment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("expId") String expId,
            @Valid @RequestBody UpdateExperimentReq req
    ) {
        return ResponseEntity.ok(projectService.updateExperiment(user.userId(), id, expId, req));
    }

    @PatchMapping("/{id}/experiments/{expId}/status")
    public ResponseEntity<BusinessProjectDto> updateExperimentStatus(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("expId") String expId,
            @Valid @RequestBody UpdateStatusReq body
    ) {
        return ResponseEntity.ok(projectService.updateExperimentStatus(user.userId(), id, expId, body.status()));
    }

    @PostMapping("/{id}/experiments/{expId}/duplicate")
    public ResponseEntity<BusinessProjectDto> duplicateExperiment(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("expId") String expId
    ) {
        return ResponseEntity.ok(projectService.duplicateExperiment(user.userId(), id, expId));
    }

    @PostMapping("/{id}/experiments/{expId}/record-result")
    public ResponseEntity<BusinessProjectDto> recordExperimentResult(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("expId") String expId,
            @Valid @RequestBody RecordExperimentReq req
    ) {
        return ResponseEntity.ok(projectService.recordExperimentResult(user.userId(), id, expId, req));
    }

    // Branches
    @PostMapping("/{id}/branches")
    public ResponseEntity<BusinessProjectDto> createBranch(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody CreateBranchReq req
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.createBranch(user.userId(), id, req));
    }

    @PatchMapping("/{id}/branches/{bId}")
    public ResponseEntity<BusinessProjectDto> updateBranch(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("bId") String bId,
            @Valid @RequestBody UpdateBranchReq req
    ) {
        return ResponseEntity.ok(projectService.updateBranch(user.userId(), id, bId, req));
    }

    @PatchMapping("/{id}/branches/{bId}/status")
    public ResponseEntity<BusinessProjectDto> updateBranchStatus(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("bId") String bId,
            @Valid @RequestBody UpdateStatusReq body
    ) {
        return ResponseEntity.ok(projectService.updateBranchStatus(user.userId(), id, bId, body.status()));
    }

    @PostMapping("/{id}/branches/{bId}/promote")
    public ResponseEntity<BusinessProjectDto> promoteBranch(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("bId") String bId,
            @Valid @RequestBody PromoteBranchReq body
    ) {
        return ResponseEntity.ok(projectService.promoteBranch(user.userId(), id, bId, body));
    }

    @PostMapping("/{id}/branches/{bId}/select")
    public ResponseEntity<BusinessProjectDto> selectBranch(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("bId") String bId
    ) {
        return ResponseEntity.ok(projectService.selectBranch(user.userId(), id, bId));
    }

    // Prospects & Outreach
    @PostMapping("/{id}/prospects")
    public ResponseEntity<BusinessProjectDto> createProspect(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody CreateProspectReq req
    ) {
        projectOutreachService.createProspect(user.userId(), id, req);
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.getProject(user.userId(), id));
    }

    @PostMapping("/{id}/prospects/discover")
    public ResponseEntity<BusinessProjectDto> discoverProspects(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id
    ) {
        projectOutreachService.discoverProspects(user.userId(), id);
        return ResponseEntity.ok(projectService.getProject(user.userId(), id));
    }

    @PatchMapping("/{id}/prospects/{pId}")
    public ResponseEntity<BusinessProjectDto> updateProspect(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pId") String pId,
            @Valid @RequestBody UpdateProspectReq body
    ) {
        return ResponseEntity.ok(projectService.updateProspectState(user.userId(), id, pId, body.state(), body.verificationState(), body.recipientEmail()));
    }

    @PostMapping("/{id}/prospects/bulk")
    public ResponseEntity<BusinessProjectDto> bulkUpdateProspects(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody BulkUpdateProspectsReq req
    ) {
        projectOutreachService.bulkUpdateProspects(user.userId(), id, req);
        return ResponseEntity.ok(projectService.getProject(user.userId(), id));
    }

    @PostMapping("/{id}/outreach-messages")
    public ResponseEntity<BusinessProjectDto> saveOutreachMessage(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody SaveOutreachMessageReq req
    ) {
        return ResponseEntity.ok(projectService.saveOutreachMessage(user.userId(), id, req));
    }

    @PostMapping("/{id}/prospects/{pId}/draft-message")
    public ResponseEntity<DraftOutreachMessageRes> draftOutreachMessage(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pId") String pId,
            @Valid @RequestBody(required = false) DraftOutreachMessageReq req
    ) {
        return ResponseEntity.ok(projectService.draftOutreachMessage(user.userId(), id, pId, req));
    }

    @PatchMapping("/{id}/outreach-messages/{msgId}")
    public ResponseEntity<BusinessProjectDto> updateOutreachMessageState(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("msgId") String msgId,
            @Valid @RequestBody UpdateOutreachMessageStateReq body
    ) {
        return ResponseEntity.ok(projectService.updateOutreachMessageState(user.userId(), id, msgId, body.reviewState()));
    }

    @PostMapping("/{id}/campaigns")
    public ResponseEntity<BusinessProjectDto> createCampaign(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody(required = false) CreateCampaignReq req
    ) {
        projectOutreachService.createCampaign(user.userId(), id, req);
        return ResponseEntity.status(HttpStatus.CREATED).body(projectService.getProject(user.userId(), id));
    }

    public record CreateCampaignReq(
            @Size(max = 500) String name,
            @Size(max = 500) String target,
            @Size(max = 2000) String painHypothesis,
            @Size(max = 2000) String valueProp,
            @Size(max = 1000) String ask,
            @Size(max = 50) String tone
    ) {}

    public record DraftOutreachMessageReq(
            @Size(max = 50) String tone,
            @Size(max = 64) String campaignId
    ) {}

    public record DraftOutreachMessageRes(
            String subject,
            String body
    ) {}

    @PostMapping("/{id}/campaigns/{cId}/approve")
    public ResponseEntity<BusinessProjectDto> approveCampaign(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("cId") String cId
    ) {
        projectOutreachService.approveCampaign(user.userId(), id, cId);
        return ResponseEntity.ok(projectService.getProject(user.userId(), id));
    }

    @PostMapping("/{id}/campaigns/{cId}/replies")
    public ResponseEntity<BusinessProjectDto> recordCampaignReplies(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("cId") String cId,
            @Valid @RequestBody RecordRepliesReq req
    ) {
        return ResponseEntity.ok(projectService.recordCampaignReplies(user.userId(), id, cId, req.replies()));
    }

    @PostMapping("/{id}/campaigns/{cId}/dispatch")
    public ResponseEntity<DispatchStartedDto> dispatchCampaign(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("cId") String cId
    ) {
        projectService.assertProjectPermission(user.userId(), id, dev.anlyzr.api.team.TeamPermission.OUTREACH_SEND);
        CampaignDispatcherService.DispatchStartedDto result = campaignDispatcherService.dispatch(user.userId(), id, cId);
        return ResponseEntity.ok(new DispatchStartedDto(
                result.campaignId(), result.queuedCount(), result.status()));
    }

    @GetMapping("/{id}/campaigns/{cId}/delivery-status")
    public ResponseEntity<List<DeliveryLogDto>> getCampaignDeliveryStatus(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("cId") String cId,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        projectService.assertProjectPermission(user.userId(), id, dev.anlyzr.api.team.TeamPermission.PROJECT_READ);
        List<dev.anlyzr.domain.outreach.DeliveryLog> logs = limit == null
                ? campaignDispatcherService.getDeliveryStatus(id, cId)
                : campaignDispatcherService.getDeliveryStatus(id, cId, limit);
        List<DeliveryLogDto> dtos = logs.stream().map(dl -> new DeliveryLogDto(
                dl.getId(),
                dl.getOutreachMessageId(),
                dl.getToEmail(),
                dl.getStatus().name(),
                dl.getProvider(),
                dl.getAttemptCount(),
                dl.getDeliveredAt() != null ? dl.getDeliveredAt().toString() : null,
                dl.getLastAttemptedAt() != null ? dl.getLastAttemptedAt().toString() : null,
                dl.getErrorMessage(),
                dl.getOpenCount(),
                dl.getClickCount(),
                dl.isConfirmedNotSent()
        )).toList();
        return ResponseEntity.ok(dtos);
    }

    // Landing Pages
    @PostMapping("/{id}/campaigns/{cId}/deliveries/{deliveryId}/reconcile")
    public ResponseEntity<Void> reconcileDelivery(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable("id") String id,
            @PathVariable("cId") String campaignId, @PathVariable("deliveryId") String deliveryId,
            @Valid @RequestBody ReconcileDeliveryReq request) {
        campaignDispatcherService.reconcileDelivery(user.userId(), id, campaignId, deliveryId,
                request.outcome(), request.attemptCount());
        return ResponseEntity.noContent().build();
    }

    public record ReconcileDeliveryReq(
            @jakarta.validation.constraints.NotNull dev.anlyzr.api.outreach.OutreachDeliveryAttemptService.ReconciliationOutcome outcome,
            @jakarta.validation.constraints.Min(1) int attemptCount,
            @jakarta.validation.constraints.AssertTrue boolean finalProviderReview) {}

    @PostMapping("/{id}/campaigns/{cId}/deliveries/{deliveryId}/retry")
    public ResponseEntity<Void> retryDelivery(
            @AuthenticationPrincipal AuthenticatedUser user, @PathVariable("id") String id,
            @PathVariable("cId") String campaignId, @PathVariable("deliveryId") String deliveryId,
            @Valid @RequestBody RetryDeliveryReq request) {
        campaignDispatcherService.retryDelivery(user.userId(), id, campaignId, deliveryId, request.attemptCount());
        return ResponseEntity.noContent().build();
    }

    public record RetryDeliveryReq(@jakarta.validation.constraints.Min(1) int attemptCount) {}

    @PatchMapping("/{id}/landing-pages/{pageId}")
    public ResponseEntity<BusinessProjectDto> updateLandingPage(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pageId") String pageId,
            @Valid @RequestBody LandingPageDto updates
    ) {
        return ResponseEntity.ok(projectService.updateLandingPage(user.userId(), id, pageId, updates));
    }

    @PostMapping("/{id}/landing-pages/{pageId}/publish")
    public ResponseEntity<BusinessProjectDto> publishLandingPage(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pageId") String pageId
    ) {
        return ResponseEntity.ok(projectService.publishLandingPage(user.userId(), id, pageId));
    }

    @PostMapping("/{id}/landing-pages/{pageId}/unpublish")
    public ResponseEntity<BusinessProjectDto> unpublishLandingPage(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pageId") String pageId
    ) {
        return ResponseEntity.ok(projectService.unpublishLandingPage(user.userId(), id, pageId));
    }

    @GetMapping("/{id}/landing-pages/{pageId}/submissions")
    public ResponseEntity<List<PublicCtaSubmissionDto>> getLandingPageSubmissions(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pageId") String pageId,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        if (limit == null) {
            return ResponseEntity.ok(projectService.getLandingPageSubmissions(user.userId(), id, pageId));
        }
        return ResponseEntity.ok(projectService.getLandingPageSubmissions(user.userId(), id, pageId, limit));
    }

    @PostMapping("/{id}/landing-pages/{pageId}/metrics")
    public ResponseEntity<BusinessProjectDto> recordLandingPageMetrics(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("pageId") String pageId,
            @Valid @RequestBody LandingMetricsReq req
    ) {
        return ResponseEntity.ok(projectService.recordLandingPageMetrics(user.userId(), id, pageId, req));
    }

    // Category
    @PatchMapping("/{id}/icp")
    public ResponseEntity<BusinessProjectDto> updateIcp(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody IcpProfileDto updates
    ) {
        return ResponseEntity.ok(projectService.updateIcp(user.userId(), id, updates));
    }

    @PatchMapping("/{id}/category")
    public ResponseEntity<BusinessProjectDto> updateCategory(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody UpdateCategoryReq body
    ) {
        return ResponseEntity.ok(projectService.updateValidationCategory(user.userId(), id, body.category()));
    }

    // Metrics
    @PostMapping("/{id}/metrics")
    public ResponseEntity<BusinessProjectDto> recordMetric(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @Valid @RequestBody RecordMetricReq req
    ) {
        return ResponseEntity.ok(projectService.recordMetric(user.userId(), id, req));
    }

    @DeleteMapping("/{id}/metrics")
    public ResponseEntity<BusinessProjectDto> deleteMetricByParam(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @RequestParam("label") String label
    ) {
        return ResponseEntity.ok(projectService.deleteMetric(user.userId(), id, label));
    }

    @DeleteMapping("/{id}/metrics/{label}")
    public ResponseEntity<BusinessProjectDto> deleteMetric(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable("id") String id,
            @PathVariable("label") String label
    ) {
        return ResponseEntity.ok(projectService.deleteMetric(user.userId(), id, label));
    }
}
