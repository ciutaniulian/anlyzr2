package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.swot.SwotService;
import dev.anlyzr.controlplane.AgentTask;
import dev.anlyzr.controlplane.BoardQueuePublisher;
import dev.anlyzr.controlplane.RunArtifact;
import dev.anlyzr.controlplane.ValidationBoardArgument;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.controlplane.ValidationBoardWorker;
import dev.anlyzr.controlplane.ValidationRun;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import java.util.concurrent.TimeUnit;

@Service
public class McpToolRegistry {
    public static final String SYNTHETIC_CERTAINTY_NOTE =
            "Synthetic AI board critique — observed real-world evidence required to unlock BUILD";

    private final ProjectService projectService;
    private final ValidationBoardService boardService;
    private final BoardQueuePublisher boardQueue;
    private final McpIdeaCreationService ideaCreation;
    private final TeamAccessService teamAccess;
    private final ObjectMapper objectMapper;
    private final SwotService swot;

    @Autowired(required = false)
    private ValidationBoardWorker boardWorker;

    @Value("${anlyzr.board.provider:disabled}")
    private String configuredBoardProvider;

    @Value("${anlyzr.board.worker.enabled:false}")
    private boolean boardWorkerEnabled;

    public McpToolRegistry(ProjectService projectService, ValidationBoardService boardService,
                           BoardQueuePublisher boardQueue, McpIdeaCreationService ideaCreation,
                           TeamAccessService teamAccess, ObjectMapper objectMapper, SwotService swot) {
        this.projectService = projectService;
        this.boardService = boardService;
        this.boardQueue = boardQueue;
        this.ideaCreation = ideaCreation;
        this.teamAccess = teamAccess;
        this.objectMapper = objectMapper;
        this.swot = swot;
    }

    public void setBoardWorker(ValidationBoardWorker boardWorker) {
        this.boardWorker = boardWorker;
    }

    public List<Map<String, Object>> getToolDefinitions() {
        List<Map<String, Object>> tools = new ArrayList<>();

        // 1. anlyzr_inspect_project
        tools.add(Map.of(
                "name", "anlyzr_inspect_project",
                "description", "Returns an accessible project's persisted stage, confidence score, verdict, supporting context, and hypothesis count.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "Unique identifier of the project")
                        ),
                        "required", List.of("projectId")
                )
        ));

        // 2. anlyzr_validate_hypothesis
        var validateProps = new LinkedHashMap<String, Object>();
        validateProps.put("projectId", Map.of("type", "string", "description", "Project ID to validate"));
        validateProps.put("provider", Map.of("type", "string", "description", "Must match the provider configured on this server; omit to use that provider"));
        validateProps.put("mode", Map.of(
                "type", "string",
                "enum", List.of("quick_triad", "full_board"),
                "default", "quick_triad",
                "description", "Execution mode: 'quick_triad' (3 high-signal roles: problem_investigator, distribution_investigator, prosecutor) or 'full_board' (all 10 roles)"
        ));
        validateProps.put("waitSeconds", Map.of(
                "type", "integer",
                "minimum", 0,
                "maximum", 25,
                "default", 15,
                "description", "Seconds (0..25, default 15) to wait for board completion before returning"
        ));
        tools.add(Map.of(
                "name", "anlyzr_validate_hypothesis",
                "description", "Queues a durable validation board run ('quick_triad' or 'full_board') and polls up to waitSeconds for synthetic adversarial critique, blind spots, and recommended first experiment.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", validateProps,
                        "required", List.of("projectId")
                )
        ));

        // 3. anlyzr_get_board_run
        tools.add(Map.of(
                "name", "anlyzr_get_board_run",
                "description", "Inspects a validation board run's status, pipelineVersion, completed role arguments, prosecutor objections, synthetic certainty score, and recommended experiment designs.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "Project ID to inspect"),
                                "runId", Map.of("type", "string", "description", "Optional validation board run ID; defaults to the latest run for the project")
                        ),
                        "required", List.of("projectId")
                )
        ));

        // 4. anlyzr_get_verdict
        tools.add(Map.of(
                "name", "anlyzr_get_verdict",
                "description", "Returns an accessible project's persisted confidence score, current verdict, rationale, and supporting context.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "The ID of the project to evaluate")
                        ),
                        "required", List.of("projectId")
                )
        ));

        // 5. anlyzr_create_idea
        var hypothesisItemProps = new LinkedHashMap<String, Object>();
        hypothesisItemProps.put("category", Map.of("type", "string", "description", "Hypothesis category (e.g. Problem, Customer, Distribution, Monetization, Feasibility)"));
        hypothesisItemProps.put("statement", Map.of("type", "string", "maxLength", 500, "description", "Falsifiable hypothesis statement (<= 500 chars)"));
        hypothesisItemProps.put("unresolvedQuestion", Map.of("type", "string", "maxLength", 500, "description", "Concrete question or falsification threshold (<= 500 chars)"));
        hypothesisItemProps.put("riskLevel", Map.of("type", "string", "enum", List.of("critical", "high", "medium", "low"), "description", "Optional risk level"));

        var createIdeaProps = new LinkedHashMap<String, Object>();
        createIdeaProps.put("name", Map.of("type", "string", "description", "The name of the product or startup idea"));
        createIdeaProps.put("originalIdea", Map.of("type", "string", "description", "A concise statement of problem, solution, and core value proposition"));
        createIdeaProps.put("targetCustomer", Map.of("type", "string", "description", "The initial ideal customer profile (ICP) or audience"));
        createIdeaProps.put("businessCategory", Map.of("type", "string", "description", "Business category e.g. 'b2b_saas', 'developer_tool', 'marketplace'"));
        createIdeaProps.put("hypotheses", Map.of(
                "type", "array",
                "maxItems", 8,
                "description", "Optional caller-provided structured hypotheses (max 8); omit to generate domain-specific falsifiable hypotheses",
                "items", Map.of(
                        "type", "object",
                        "properties", hypothesisItemProps,
                        "required", List.of("category", "statement", "unresolvedQuestion")
                )
        ));
        tools.add(Map.of(
                "name", "anlyzr_create_idea",
                "description", "Initializes a new business concept with caller-provided or domain-specific falsifiable hypotheses.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", createIdeaProps,
                        "required", List.of("name", "originalIdea", "targetCustomer")
                )
        ));

        // 6. anlyzr_launch_smoke_test
        var smokeTestProps = new LinkedHashMap<String, Object>();
        smokeTestProps.put("projectId", Map.of("type", "string", "description", "Project ID"));
        smokeTestProps.put("hypothesisId", Map.of("type", "string", "description", "Optional target hypothesis ID; defaults to the riskiest untested hypothesis"));
        smokeTestProps.put("headline", Map.of("type", "string", "description", "Landing page headline"));
        smokeTestProps.put("subheadline", Map.of("type", "string", "description", "Landing page subheadline"));
        smokeTestProps.put("bullets", Map.of("type", "array", "items", Map.of("type", "string"), "description", "Optional value proposition bullet points"));
        smokeTestProps.put("ctaLabel", Map.of("type", "string", "description", "Call-to-action button label"));
        smokeTestProps.put("minimumSampleSize", Map.of("type", "integer", "minimum", 5, "default", 50, "description", "Minimum visitor sample size required before decision (default 50, >= 5)"));
        smokeTestProps.put("successThreshold", Map.of("type", "string", "default", "10% CTA conversion", "description", "Predeclared conversion threshold e.g. '10% CTA conversion'"));
        smokeTestProps.put("slug", Map.of("type", "string", "description", "Optional custom public URL slug for /v/{slug}"));
        tools.add(Map.of(
                "name", "anlyzr_launch_smoke_test",
                "description", "Atomically creates or updates a running smoke-test experiment linked to the target hypothesis, configures and publishes the project's validation landing page, and returns the live public URL (/v/{slug}).",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", smokeTestProps,
                        "required", List.of("projectId", "headline", "subheadline", "ctaLabel")
                )
        ));

        // 7. anlyzr_check_experiment_pulse
        tools.add(Map.of(
                "name", "anlyzr_check_experiment_pulse",
                "description", "Returns live landing page telemetry (visitors, ctaSubmissions, conversionRate, published, publicUrl), outreach reply counts, observed vs. synthetic evidence breakdown, updated certainty score, current verdict, and threshold evaluation (BUILD, PIVOT, or TEST_MORE).",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "Project ID"),
                                "experimentId", Map.of("type", "string", "description", "Optional experiment ID; defaults to active smoke-test experiment")
                        ),
                        "required", List.of("projectId")
                )
        ));

        // 8. anlyzr_branch_pivot
        tools.add(Map.of(
                "name", "anlyzr_branch_pivot",
                "description", "Branches project with refined ICP or positioning when a pivot is recommended, maintaining versioned lineage.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "The ID of the project to pivot"),
                                "name", Map.of("type", "string", "description", "Name of the pivot branch"),
                                "reason", Map.of("type", "string", "description", "Why this pivot is being made"),
                                "changedTargetCustomer", Map.of("type", "string", "description", "The new or refined ICP"),
                                "changedValueProposition", Map.of("type", "string", "description", "The adapted value proposition")
                        ),
                        "required", List.of("projectId", "name", "reason")
                )
        ));

        // 9. anlyzr_export_build_spec
        tools.add(Map.of(
                "name", "anlyzr_export_build_spec",
                "description", "When verdict is 'BUILD' (or forced), exports an evidence-backed project brief. MVP scope and architecture remain decisions to make.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "The ID of the project to export"),
                                "format", Map.of("type", "string", "description", "Output format ('markdown' or 'json')", "enum", List.of("markdown", "json"), "default", "markdown"),
                                "force", Map.of("type", "boolean", "description", "If true, exports a draft brief even if verdict is not BUILD", "default", false)
                        ),
                        "required", List.of("projectId")
                )
        ));

        var properties = new LinkedHashMap<String, Object>();
        properties.put("projectId", Map.of("type", "string"));
        properties.put("entryId", Map.of("type", "string", "description", "Omit to create; required to update or delete"));
        properties.put("version", Map.of("type", "integer", "minimum", 0, "description", "Current saved version; required to update or delete"));
        properties.put("category", Map.of("type", "string", "enum", List.of("strength", "weakness", "opportunity", "threat")));
        properties.put("statement", Map.of("type", "string", "minLength", 1, "maxLength", 2000));
        properties.put("evidenceId", Map.of("type", List.of("string", "null"), "description", "Optional evidence ID in this project; does not verify the assessment"));
        for (String action : List.of("get", "save", "delete")) {
            tools.add(Map.of("name", "anlyzr_" + action + "_swot" + (action.equals("get") ? "" : "_entry"),
                    "description", action.equals("get") ? "Read the project's saved user-authored SWOT and original evidence statuses."
                            : action.equals("save") ? "Create or update a user-authored SWOT entry. Updates require its entryId and current version."
                            : "Delete a saved SWOT entry using its entryId and current version; linked evidence is preserved.",
                    "inputSchema", Map.of("type", "object", "properties", properties,
                            "required", action.equals("get") ? List.of("projectId")
                                    : action.equals("save") ? List.of("projectId", "category", "statement")
                                    : List.of("projectId", "entryId", "version"))));
        }
        return tools;
    }

    public boolean isValidationAvailable() {
        return boardWorkerEnabled && configuredBoardProvider != null && !"disabled".equals(configuredBoardProvider);
    }

    public Map<String, Object> executeTool(String userId, McpSession session, String toolName, JsonNode arguments) throws Exception {
        if (session != null && !session.hasScope("mcp:write") &&
                Set.of("anlyzr_validate_hypothesis", "anlyzr_run_board_critique", "anlyzr_create_idea",
                        "anlyzr_branch_pivot", "anlyzr_save_swot_entry", "anlyzr_delete_swot_entry",
                        "anlyzr_launch_smoke_test").contains(toolName)) {
            return Map.of("isError", true, "content", List.of(Map.of("type", "text", "text", "MCP write scope required")));
        }
        if (session != null && !session.hasScope("mcp:read") &&
                Set.of("anlyzr_inspect_project", "anlyzr_get_board_run", "anlyzr_get_verdict",
                        "anlyzr_check_experiment_pulse", "anlyzr_export_build_spec", "anlyzr_get_swot").contains(toolName)) {
            return Map.of("isError", true, "content", List.of(Map.of("type", "text", "text", "MCP read scope required")));
        }
        if (Set.of("anlyzr_inspect_project", "anlyzr_validate_hypothesis", "anlyzr_run_board_critique",
                "anlyzr_get_board_run", "anlyzr_stream_analysis", "anlyzr_get_verdict", "anlyzr_branch_pivot",
                "anlyzr_export_build_spec", "anlyzr_launch_smoke_test", "anlyzr_check_experiment_pulse").contains(toolName)) {

            teamAccess.requireProject(userId, requireString(arguments, "projectId"));
            TeamPermission permission = switch (toolName) {
                case "anlyzr_validate_hypothesis", "anlyzr_run_board_critique" -> TeamPermission.BOARD_RUN;
                case "anlyzr_branch_pivot", "anlyzr_launch_smoke_test" -> TeamPermission.PROJECT_WRITE;
                default -> TeamPermission.PROJECT_READ;
            };
            if (permission != TeamPermission.PROJECT_READ) {
                teamAccess.requireProject(userId, requireString(arguments, "projectId"), permission);
            }
        }
        return switch (toolName) {
            case "anlyzr_inspect_project" -> executeInspectProject(userId, arguments);
            case "anlyzr_validate_hypothesis", "anlyzr_run_board_critique" -> executeValidateHypothesis(userId, arguments);
            case "anlyzr_get_board_run" -> executeGetBoardRun(userId, arguments);
            case "anlyzr_stream_analysis" -> executeStreamAnalysis(userId, session, arguments);
            case "anlyzr_get_verdict" -> executeGetVerdict(userId, arguments);
            case "anlyzr_create_idea" -> executeCreateIdea(userId, arguments);
            case "anlyzr_launch_smoke_test" -> executeLaunchSmokeTest(userId, arguments);
            case "anlyzr_check_experiment_pulse" -> executeCheckExperimentPulse(userId, arguments);
            case "anlyzr_branch_pivot" -> executeBranchPivot(userId, arguments);
            case "anlyzr_export_build_spec" -> executeExportBuildSpec(userId, arguments);
            case "anlyzr_get_swot", "anlyzr_save_swot_entry", "anlyzr_delete_swot_entry" -> executeSwot(userId, toolName, arguments);
            default -> throw new McpInvalidParamsException("Unknown tool: " + toolName);
        };
    }

    private Map<String, Object> executeSwot(String userId, String tool, JsonNode args) throws Exception {
        String project = requireString(args, "projectId");
        List<SwotService.Entry> entries;
        if (tool.equals("anlyzr_get_swot")) entries = swot.list(userId, project);
        else if (tool.equals("anlyzr_delete_swot_entry")) entries = swot.delete(userId, project, requireString(args, "entryId"), swotVersion(args));
        else {
            SwotService.Category category;
            try { category = SwotService.Category.valueOf(requireString(args, "category")); }
            catch (IllegalArgumentException invalid) { throw new McpInvalidParamsException("Invalid SWOT category"); }
            var draft = new SwotService.Draft(category, requireString(args, "statement"),
                    args.hasNonNull("evidenceId") ? requireString(args, "evidenceId") : null);
            entries = args.hasNonNull("entryId") ? swot.update(userId, project, requireString(args, "entryId"), swotVersion(args), draft)
                    : swot.create(userId, project, draft);
        }
        return formatTextContent(objectMapper.writeValueAsString(entries));
    }

    private long swotVersion(JsonNode args) {
        JsonNode version = args.get("version");
        if (version == null || !version.isIntegralNumber() || !version.canConvertToLong() || version.longValue() < 0)
            throw new McpInvalidParamsException("A current nonnegative SWOT version is required");
        return version.longValue();
    }

    private Map<String, Object> executeInspectProject(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        ProjectContext ctx = resolveProject(userId, projectId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("projectId", ctx.id);
        result.put("name", ctx.name);
        result.put("originalIdea", ctx.originalIdea);
        result.put("targetCustomer", ctx.targetCustomer);
        result.put("stage", ctx.stage);
        result.put("certaintyScore", ctx.confidence);
        result.put("verdict", ctx.verdict);
        result.put("verdictReason", ctx.verdictReason);
        result.put("hypothesesCount", ctx.hypothesesCount);
        result.put("metrics", Map.of(
                "visitors", ctx.visitors,
                "signups", ctx.signups,
                "conversionRate", ctx.conversionRate
        ));
        result.put("strongestSupport", ctx.strongestSupport);
        result.put("strongestContradiction", ctx.strongestContradiction);

        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private Map<String, Object> executeValidateHypothesis(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String mode = "quick_triad";
        if (args != null && args.hasNonNull("mode")) {
            String rawMode = args.get("mode").asText("").trim().toLowerCase(Locale.ROOT);
            if (!Set.of("quick_triad", "full_board").contains(rawMode)) {
                throw new McpInvalidParamsException("Invalid mode '" + rawMode + "': must be 'quick_triad' or 'full_board'");
            }
            mode = rawMode;
        }
        int waitSeconds = 15;
        if (args != null && args.hasNonNull("waitSeconds")) {
            JsonNode waitNode = args.get("waitSeconds");
            if (!waitNode.isIntegralNumber() || !waitNode.canConvertToInt()) {
                throw new McpInvalidParamsException("waitSeconds must be an integer between 0 and 25");
            }
            waitSeconds = waitNode.intValue();
            if (waitSeconds < 0 || waitSeconds > 25) {
                throw new McpInvalidParamsException("waitSeconds must be between 0 and 25");
            }
        }
        if (!isValidationAvailable()) {
            throw new IllegalStateException("Validation board is not configured for processing");
        }
        String provider = args != null && args.hasNonNull("provider")
                ? args.get("provider").asText(configuredBoardProvider)
                : configuredBoardProvider;
        if (!configuredBoardProvider.equals(provider)) {
            throw new McpInvalidParamsException("Requested provider is unavailable: " + provider);
        }
        ProjectContext ctx = resolveProject(userId, projectId);
        String idempotencyKey = UUID.randomUUID().toString();
        ValidationRun run = boardService.start(userId, projectId, idempotencyKey, provider, null, mode);
        if (run == null) {
            run = boardService.start(userId, projectId, idempotencyKey, provider, null);
        }
        boardQueue.publish(run.getId());

        if (waitSeconds > 0) {
            if (boardWorker != null) {
                boardWorker.poll();
            }
            long deadlineNanos = System.nanoTime() + TimeUnit.SECONDS.toNanos(waitSeconds);
            while (System.nanoTime() < deadlineNanos) {
                ValidationBoardService.RunSnapshot snap = boardService.runSnapshot(userId, projectId, run.getId());
                if (snap != null && snap.run() != null) {
                    run = snap.run();
                    if (Set.of("completed", "failed", "cancelled").contains(run.getStatus())) {
                        ProjectContext refreshedCtx = resolveProject(userId, projectId);
                        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter()
                                .writeValueAsString(buildBoardRunPayload(projectId, refreshedCtx, snap, mode)));
                    }
                }
                if (boardWorker != null) {
                    boardWorker.poll();
                }
                long remainingMs = TimeUnit.NANOSECONDS.toMillis(deadlineNanos - System.nanoTime());
                if (remainingMs <= 0) {
                    break;
                }
                Thread.sleep(Math.min(75L, remainingMs));
            }
        }

        ValidationBoardService.RunSnapshot finalSnap = boardService.runSnapshot(userId, projectId, run.getId());
        if (finalSnap != null && finalSnap.run() != null) {
            run = finalSnap.run();
            if ("completed".equals(run.getStatus()) && waitSeconds > 0) {
                ProjectContext refreshedCtx = resolveProject(userId, projectId);
                return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter()
                        .writeValueAsString(buildBoardRunPayload(projectId, refreshedCtx, finalSnap, mode)));
            }
        }

        String pipelineVersion = run.getPipelineVersion() != null
                ? run.getPipelineVersion()
                : ValidationBoardService.resolvePipelineVersion(mode);
        Map<String, Object> pending = new LinkedHashMap<>();
        pending.put("runId", run.getId());
        pending.put("projectId", projectId);
        pending.put("mode", mode);
        pending.put("pipelineVersion", pipelineVersion);
        pending.put("status", run.getStatus());
        pending.put("provider", provider);
        pending.put("evidenceType", "synthetic");
        pending.put("certaintyNote", SYNTHETIC_CERTAINTY_NOTE);
        pending.put("buildUnlocked", false);
        pending.put("message", "Validation board run queued. Call `anlyzr_get_board_run` with projectId and runId to inspect status and results.");
        pending.put("nextAction", "Call `anlyzr_get_board_run` with {\"projectId\":\"" + projectId + "\",\"runId\":\"" + run.getId() + "\"}");
        return formatTextContent(objectMapper.writeValueAsString(pending));
    }

    private Map<String, Object> executeGetBoardRun(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String runId = (args != null && args.hasNonNull("runId") && !args.get("runId").asText().isBlank())
                ? args.get("runId").asText().trim()
                : null;
        ProjectContext ctx = resolveProject(userId, projectId);
        ValidationBoardService.RunSnapshot runSnapshot;
        if (runId != null) {
            runSnapshot = boardService.runSnapshot(userId, projectId, runId);
            if (runSnapshot == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Validation board run not found");
            }
        } else {
            runSnapshot = boardService.latest(userId, projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No validation board run found for project"));
        }
        String mode = ValidationBoardService.PIPELINE_TRIAD_V1.equals(runSnapshot.run().getPipelineVersion())
                ? "quick_triad"
                : "full_board";
        Map<String, Object> payload = buildBoardRunPayload(projectId, ctx, runSnapshot, mode);
        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(payload));
    }

    private Map<String, Object> buildBoardRunPayload(
            String projectId,
            ProjectContext ctx,
            ValidationBoardService.RunSnapshot runSnapshot,
            String requestedMode
    ) {
        ValidationRun run = runSnapshot.run();
        ValidationBoardService.Snapshot snapshot = runSnapshot.snapshot();
        String pipelineVersion = run.getPipelineVersion() != null
                ? run.getPipelineVersion()
                : ValidationBoardService.resolvePipelineVersion(requestedMode);
        String resolvedMode = ValidationBoardService.PIPELINE_TRIAD_V1.equals(pipelineVersion)
                ? "quick_triad"
                : "full_board";

        List<AgentTask> tasks = snapshot != null && snapshot.tasks() != null ? snapshot.tasks() : List.of();
        List<RunArtifact> artifacts = snapshot != null && snapshot.artifacts() != null ? snapshot.artifacts() : List.of();
        List<ValidationBoardArgument> arguments = snapshot != null && snapshot.arguments() != null ? snapshot.arguments() : List.of();

        Map<String, AgentTask> taskById = new LinkedHashMap<>();
        for (AgentTask task : tasks) {
            if (task != null && task.getId() != null) {
                taskById.put(task.getId(), task);
            }
        }

        List<Map<String, Object>> completedRoles = new ArrayList<>();
        List<String> prosecutorObjections = new ArrayList<>();
        Set<String> blindSpotsSet = new LinkedHashSet<>();
        List<Map<String, Object>> recommendedExperiments = new ArrayList<>();
        List<Integer> claimConfidences = new ArrayList<>();

        for (RunArtifact artifact : artifacts) {
            if (artifact == null || artifact.getContentJson() == null) continue;
            AgentTask task = taskById.get(artifact.getTaskId());
            String role = task != null && task.getRole() != null
                    ? task.getRole()
                    : (artifact.getArtifactType() != null ? artifact.getArtifactType().replace(".result", "") : "unknown");
            try {
                ValidationBoardService.Result parsed = objectMapper.readValue(
                        artifact.getContentJson(), ValidationBoardService.Result.class);
                Map<String, Object> roleItem = new LinkedHashMap<>();
                roleItem.put("role", role);
                roleItem.put("phase", task != null ? task.getPhase() : "investigation");
                roleItem.put("status", task != null ? task.getStatus() : "completed");
                roleItem.put("summary", parsed.summary());
                roleItem.put("criticalAssumptions", parsed.criticalAssumptions() != null ? parsed.criticalAssumptions() : List.of());
                completedRoles.add(roleItem);

                if (parsed.claims() != null) {
                    for (ValidationBoardService.ClaimInput claim : parsed.claims()) {
                        if (claim != null) {
                            claimConfidences.add(claim.confidence());
                        }
                    }
                }
                if (parsed.criticalAssumptions() != null) {
                    for (String assumption : parsed.criticalAssumptions()) {
                        if (assumption != null && !assumption.isBlank()) {
                            blindSpotsSet.add(assumption.trim());
                        }
                    }
                }
                if (parsed.arguments() != null) {
                    for (ValidationBoardService.ArgumentInput arg : parsed.arguments()) {
                        if (arg == null || arg.statement() == null || arg.statement().isBlank()) continue;
                        String kind = arg.kind() != null ? arg.kind().trim().toLowerCase(Locale.ROOT) : "";
                        if ("prosecutor".equals(role) || "attack".equals(kind) || "con".equals(kind) || kind.startsWith("fatal_")) {
                            if (!prosecutorObjections.contains(arg.statement().trim())) {
                                prosecutorObjections.add(arg.statement().trim());
                            }
                        }
                        if ("unknown".equals(kind) || "attack".equals(kind)) {
                            blindSpotsSet.add(arg.statement().trim());
                        }
                    }
                }
                if (parsed.experiments() != null) {
                    for (ValidationBoardService.ExperimentInput exp : parsed.experiments()) {
                        if (exp == null) continue;
                        Map<String, Object> expMap = new LinkedHashMap<>();
                        expMap.put("type", exp.type() != null ? exp.type() : "smoke_test");
                        expMap.put("hypothesis", exp.hypothesis() != null ? exp.hypothesis() : ctx.originalIdea);
                        expMap.put("method", exp.method() != null ? exp.method() : "Smoke-test landing page");
                        expMap.put("audience", exp.audience() != null ? exp.audience() : ctx.targetCustomer);
                        expMap.put("metricLabel", exp.metricLabel() != null ? exp.metricLabel() : "CTA conversion rate");
                        expMap.put("successCriteria", exp.successCriteria() != null ? exp.successCriteria() : ">= 10% CTA conversion");
                        recommendedExperiments.add(expMap);
                    }
                }
            } catch (Exception ignored) {
                // Keep snapshot readable even if a historical artifact has unexpected JSON
            }
        }

        List<Map<String, Object>> roleArguments = new ArrayList<>();
        for (ValidationBoardArgument arg : arguments) {
            if (arg == null) continue;
            AgentTask task = taskById.get(arg.getTaskId());
            String role = task != null && task.getRole() != null ? task.getRole() : "board";
            Map<String, Object> argMap = new LinkedHashMap<>();
            argMap.put("id", arg.getId());
            argMap.put("role", role);
            argMap.put("kind", arg.getKind());
            argMap.put("statement", arg.getStatement());
            argMap.put("status", arg.getStatus());
            roleArguments.add(argMap);

            if (arg.getStatement() != null && !arg.getStatement().isBlank()) {
                if ("attack".equalsIgnoreCase(arg.getKind()) || "prosecutor".equalsIgnoreCase(role)) {
                    if (!prosecutorObjections.contains(arg.getStatement().trim())) {
                        prosecutorObjections.add(arg.getStatement().trim());
                    }
                }
                if ("attack".equalsIgnoreCase(arg.getKind()) || "unknown".equalsIgnoreCase(arg.getKind())) {
                    blindSpotsSet.add(arg.getStatement().trim());
                }
            }
        }

        if (recommendedExperiments.isEmpty()) {
            Map<String, Object> defaultExp = new LinkedHashMap<>();
            defaultExp.put("type", "smoke_test");
            defaultExp.put("hypothesis", ctx.originalIdea);
            defaultExp.put("method", "Publish a targeted smoke-test landing page for " + ctx.targetCustomer);
            defaultExp.put("audience", ctx.targetCustomer);
            defaultExp.put("metricLabel", "CTA Conversion Rate");
            defaultExp.put("successCriteria", ">= 10% CTA conversion across 50 visitors");
            recommendedExperiments.add(defaultExp);
        }

        int syntheticCertainty = Math.min(60, Math.max(20, ctx.confidence));

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("runId", run.getId());
        payload.put("projectId", projectId);
        payload.put("status", run.getStatus());
        payload.put("mode", resolvedMode);
        payload.put("pipelineVersion", pipelineVersion);
        payload.put("provider", run.getProvider() != null ? run.getProvider() : configuredBoardProvider);
        payload.put("evidenceType", "synthetic");
        payload.put("certaintyScore", syntheticCertainty);
        payload.put("syntheticCertaintyScore", syntheticCertainty);
        payload.put("certaintyNote", SYNTHETIC_CERTAINTY_NOTE);
        payload.put("buildUnlocked", false);
        payload.put("taskCount", tasks.size());
        payload.put("completedTaskCount", tasks.stream().filter(t -> "completed".equals(t.getStatus())).count());
        payload.put("critique", completedRoles);
        payload.put("completedRoles", completedRoles);
        payload.put("roleArguments", roleArguments);
        payload.put("prosecutorObjections", prosecutorObjections);
        payload.put("topBlindSpots", new ArrayList<>(blindSpotsSet));
        payload.put("recommendedFirstExperiment", recommendedExperiments.get(0));
        payload.put("recommendedExperiments", recommendedExperiments);
        payload.put("suggestedNextStep", "Run `anlyzr_launch_smoke_test` to deploy the recommended first experiment and collect observed buyer conversions.");
        return payload;
    }

    private Map<String, Object> executeStreamAnalysis(String userId, McpSession session, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        resolveProject(userId, projectId);
        return Map.of("isError", true, "content", List.of(Map.of("type", "text", "text",
                "Live board progress streaming is unavailable. Use `anlyzr_get_board_run` or the validation board run API to inspect durable status.")));
    }

    private Map<String, Object> executeGetVerdict(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        ProjectContext ctx = resolveProject(userId, projectId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("projectId", ctx.id);
        result.put("projectName", ctx.name);
        result.put("certaintyScore", ctx.confidence);
        result.put("officialVerdict", ctx.verdict);
        result.put("rationale", ctx.verdictReason);
        result.put("provenance", Map.of(
                "strongestSupport", ctx.strongestSupport,
                "strongestContradiction", ctx.strongestContradiction,
                "biggestUnknown", ctx.biggestUnknown
        ));
        result.put("metrics", Map.of(
                "visitors", ctx.visitors,
                "signups", ctx.signups,
                "conversionRate", ctx.conversionRate
        ));
        result.put("nextAutonomousAction", ctx.verdict.equals("BUILD")
                ? "Verdict is BUILD! Run `anlyzr_export_build_spec` to generate production product specification."
                : ctx.verdict.equals("PIVOT")
                ? "Verdict is PIVOT. Run `anlyzr_branch_pivot` to adjust ICP or value proposition."
                : "Gather additional evidence via landing page signups or cold customer outreach.");

        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private Map<String, Object> executeCreateIdea(String userId, JsonNode args) throws Exception {
        String name = requireString(args, "name");
        String originalIdea = requireString(args, "originalIdea");
        String targetCustomer = requireString(args, "targetCustomer");
        String category = args.has("businessCategory") ? args.get("businessCategory").asText("b2b_saas") : "b2b_saas";

        List<McpIdeaCreationService.HypothesisDraft> customHypotheses = parseCustomHypotheses(args);

        BusinessProjectDto created;
        if (customHypotheses.isEmpty()) {
            created = ideaCreation.create(userId, name, originalIdea, targetCustomer, category);
        } else {
            created = ideaCreation.create(userId, name, originalIdea, targetCustomer, category, customHypotheses);
            if (created == null) {
                created = ideaCreation.create(userId, name, originalIdea, targetCustomer, category);
            }
        }

        String projectId = created.id();
        int confidence = created.confidence();
        String verdict = created.recommendedDecision() != null ? created.recommendedDecision().toUpperCase() : "NOT_RECORDED";
        List<Map<String, String>> hypotheses = created.hypotheses().stream().map(h -> Map.of(
                "id", h.id(), "category", h.category(), "statement", h.statement(),
                "unresolvedQuestion", h.unresolvedQuestion() == null ? "" : h.unresolvedQuestion()
        )).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("projectId", projectId);
        result.put("name", name);
        result.put("targetCustomer", targetCustomer);
        result.put("businessCategory", category);
        result.put("baselineConfidenceScore", confidence);
        result.put("initialVerdict", verdict);
        result.put("decomposedHypotheses", hypotheses);
        result.put("suggestedNextStep", "Run `anlyzr_validate_hypothesis` to stress-test these assumptions with the Validation Board.");

        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private List<McpIdeaCreationService.HypothesisDraft> parseCustomHypotheses(JsonNode args) {
        if (args == null || !args.has("hypotheses") || args.get("hypotheses").isNull()) {
            return List.of();
        }
        JsonNode hypNode = args.get("hypotheses");
        if (!hypNode.isArray()) {
            throw new McpInvalidParamsException("'hypotheses' must be an array of hypothesis objects");
        }
        if (hypNode.isEmpty()) {
            return List.of();
        }
        List<McpIdeaCreationService.HypothesisDraft> raw = new ArrayList<>(hypNode.size());
        for (int i = 0; i < hypNode.size(); i++) {
            JsonNode item = hypNode.get(i);
            if (item == null || !item.isObject()) {
                throw new McpInvalidParamsException("Hypothesis at index " + i + " must be a JSON object");
            }
            String category = item.hasNonNull("category") ? item.get("category").asText() : null;
            String statement = item.hasNonNull("statement") ? item.get("statement").asText() : null;
            String unresolvedQuestion = item.hasNonNull("unresolvedQuestion") ? item.get("unresolvedQuestion").asText() : null;
            String riskLevel = item.hasNonNull("riskLevel") ? item.get("riskLevel").asText() : null;
            raw.add(new McpIdeaCreationService.HypothesisDraft(category, statement, unresolvedQuestion, riskLevel));
        }
        return McpIdeaCreationService.validateAndNormalizeHypotheses(raw);
    }

    private Map<String, Object> executeLaunchSmokeTest(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String headline = requireNonBlankString(args, "headline", 500);
        String subheadline = requireNonBlankString(args, "subheadline", 1000);
        String ctaLabel = requireNonBlankString(args, "ctaLabel", 200);
        String hypothesisId = args.hasNonNull("hypothesisId") && !args.get("hypothesisId").asText().isBlank()
                ? args.get("hypothesisId").asText().trim()
                : null;
        String slug = args.hasNonNull("slug") && !args.get("slug").asText().isBlank()
                ? args.get("slug").asText().trim()
                : null;

        List<String> bullets = new ArrayList<>();
        if (args.hasNonNull("bullets")) {
            JsonNode bulletsNode = args.get("bullets");
            if (!bulletsNode.isArray()) {
                throw new McpInvalidParamsException("'bullets' must be an array of strings");
            }
            if (bulletsNode.size() > 20) {
                throw new McpInvalidParamsException("'bullets' cannot exceed 20 items");
            }
            for (JsonNode b : bulletsNode) {
                if (b != null && !b.isNull() && !b.asText().isBlank()) {
                    String text = b.asText().trim();
                    if (text.length() > 500) {
                        throw new McpInvalidParamsException("Each bullet must be 500 characters or fewer");
                    }
                    bullets.add(text);
                }
            }
        }

        int minimumSampleSize = 50;
        if (args.hasNonNull("minimumSampleSize")) {
            JsonNode minNode = args.get("minimumSampleSize");
            if (!minNode.isIntegralNumber() || !minNode.canConvertToInt()) {
                throw new McpInvalidParamsException("minimumSampleSize must be an integer >= 5");
            }
            minimumSampleSize = minNode.intValue();
            if (minimumSampleSize < 5) {
                throw new McpInvalidParamsException("minimumSampleSize must be at least 5");
            }
        }

        var threshold = ConversionThreshold.fromInput(args.get("successThreshold"));

        ProjectService.SmokeTestLaunchResult launched = projectService.launchSmokeTest(
                userId,
                projectId,
                hypothesisId,
                headline,
                subheadline,
                bullets,
                ctaLabel,
                minimumSampleSize,
                threshold.label(),
                threshold.percent(),
                slug
        );

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("projectId", projectId);
        result.put("experimentId", launched.experimentId());
        result.put("hypothesisId", launched.hypothesisId());
        result.put("landingPageId", launched.landingPageId());
        result.put("slug", launched.slug());
        result.put("publicUrl", launched.publicUrl());
        result.put("apiPublicUrl", "/api/public/v/" + launched.slug());
        result.put("published", true);
        result.put("status", "running");
        result.put("minimumSampleSize", launched.minimumSampleSize());
        result.put("successThreshold", launched.successThreshold());
        result.put("successThresholdPercent", launched.successThresholdPercent());
        result.put("headline", headline);
        result.put("subheadline", subheadline);
        result.put("bullets", bullets);
        result.put("ctaLabel", ctaLabel);
        result.put("suggestedNextStep", "Share " + launched.publicUrl() + " with target buyers and call `anlyzr_check_experiment_pulse` to monitor real observed conversions.");

        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private Map<String, Object> executeCheckExperimentPulse(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String experimentId = args != null && args.hasNonNull("experimentId") && !args.get("experimentId").asText().isBlank()
                ? args.get("experimentId").asText().trim()
                : null;

        BusinessProjectDto project = projectService.getProject(userId, projectId);
        if (project == null) {
            throw new McpInvalidParamsException("Project not found");
        }

        var pulse = ExperimentPulse.evaluate(project, experimentId);
        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(pulse));
    }

    private String requireNonBlankString(JsonNode node, String fieldName, int maxLength) {
        String value = requireString(node, fieldName).trim();
        if (value.isBlank()) {
            throw new McpInvalidParamsException("Parameter '" + fieldName + "' must not be blank");
        }
        if (value.length() > maxLength) {
            throw new McpInvalidParamsException("Parameter '" + fieldName + "' must be " + maxLength + " characters or fewer");
        }
        return value;
    }

    private Map<String, Object> executeBranchPivot(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String name = requireString(args, "name");
        String reason = requireString(args, "reason");
        String changedTargetCustomer = args.has("changedTargetCustomer") ? args.get("changedTargetCustomer").asText() : null;
        String changedValueProposition = args.has("changedValueProposition") ? args.get("changedValueProposition").asText() : null;

        BusinessProjectDto before = projectService.getProject(userId, projectId);
        Set<String> previousBranchIds = before.branches().stream().map(BranchDto::id).collect(java.util.stream.Collectors.toSet());
        BusinessProjectDto updated = projectService.createBranch(userId, projectId, new CreateBranchReq(
                    name,
                    null,
                    reason,
                    List.of(),
                    changedTargetCustomer,
                    changedValueProposition,
                    "",
                    ""
        ));
        BranchDto branch = updated.branches().stream()
                .filter(item -> !previousBranchIds.contains(item.id()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Branch creation did not return a persisted branch"));

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("branchId", branch.id());
        result.put("projectId", projectId);
        result.put("branchName", branch.name());
        result.put("newTargetCustomer", branch.changedTargetCustomer());
        result.put("newValueProposition", branch.changedValueProposition());
        result.put("status", branch.status());
        result.put("message", "Branch created successfully. Run `anlyzr_validate_hypothesis` to test demand in the new segment.");

        return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(result));
    }

    private Map<String, Object> executeExportBuildSpec(String userId, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        String format = args.has("format") ? args.get("format").asText("markdown") : "markdown";
        boolean force = args.has("force") && args.get("force").asBoolean(false);

        ProjectContext ctx = resolveProject(userId, projectId);
        boolean isBuildVerdict = ctx.verdict.equalsIgnoreCase("BUILD");

        if (!isBuildVerdict && !force) {
            Map<String, Object> errorResult = new LinkedHashMap<>();
            errorResult.put("error", "VERDICT_NOT_BUILD");
            errorResult.put("currentVerdict", ctx.verdict);
            errorResult.put("certaintyScore", ctx.confidence);
            errorResult.put("message", "The project does not have a BUILD verdict. Pass `force: true` to generate a draft project brief.");
            errorResult.put("recommendation", "Gather real customer proof or run `anlyzr_branch_pivot` first.");
            return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(errorResult));
        }

        String markdownSpec = "# Project brief: " + ctx.name + "\n\n"
                + "This brief reflects recorded project fields. It is not an implementation specification.\n\n"
                + "- **Project ID**: " + ctx.id + "\n"
                + "- **Idea**: " + ctx.originalIdea + "\n"
                + "- **Target customer**: " + ctx.targetCustomer + "\n"
                + "- **Stage**: " + ctx.stage + "\n"
                + "- **Recorded recommended decision**: " + ctx.verdict + "\n"
                + "- **Recorded confidence**: " + ctx.confidence + "%\n"
                + "- **Decision rationale**: " + ctx.verdictReason + "\n"
                + "- **Recorded strongest support**: " + ctx.strongestSupport + "\n"
                + "- **Recorded strongest contradiction**: " + ctx.strongestContradiction + "\n"
                + "- **Recorded biggest unknown**: " + ctx.biggestUnknown + "\n\n"
                + "## Decisions to make before implementation\n"
                + "- MVP features and user stories: not specified by the recorded project fields.\n"
                + "- Technology, architecture, integrations, and deployment: not specified by the recorded project fields.\n";

        var swotEntries = swot.list(userId, projectId);
        markdownSpec += "\n## SWOT assessments\n\nUser-authored analysis; links preserve the evidence's original status.\n";
        for (SwotService.Category category : SwotService.Category.values()) {
            markdownSpec += "\n### " + category.name() + "\n";
            for (SwotService.Entry entry : swotEntries) {
                if (entry.category() == category) markdownSpec += "- " + entry.statement().replaceAll("\\s+", " ")
                        .replaceAll("([\\\\`*_{}\\[\\]<>#!|])", "\\\\$1")
                        + " (" + (entry.evidenceId() == null ? "No linked evidence" : "Evidence " + entry.evidenceId() + "; status: " + entry.evidenceStatus()) + ")\n";
            }
        }
        if ("json".equalsIgnoreCase(format)) {
            Map<String, Object> jsonSpec = new LinkedHashMap<>();
            jsonSpec.put("projectName", ctx.name);
            jsonSpec.put("verdict", ctx.verdict);
            jsonSpec.put("confidenceScore", ctx.confidence);
            jsonSpec.put("targetCustomer", ctx.targetCustomer);
            jsonSpec.put("briefMarkdown", markdownSpec);
            jsonSpec.put("swot", swotEntries);
            return formatTextContent(objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(jsonSpec));
        }

        return formatTextContent(markdownSpec);
    }

    private ProjectContext resolveProject(String userId, String projectId) {
        BusinessProjectDto p = projectService.getProject(userId, projectId);
        if (p != null) {
                int hypCount = p.hypotheses() != null ? p.hypotheses().size() : 0;
                int visitors = 0;
                int signups = 0;
                if (p.landingPages() != null && !p.landingPages().isEmpty()) {
                    visitors = p.landingPages().get(0).visitorCount();
                    signups = p.landingPages().get(0).signupCount();
                }
                String conversionRate = visitors > 0 ? String.format(Locale.US, "%.1f%%", (signups * 100.0) / visitors) : "0.0%";
                String strongestSupport = (p.decisionProvenance() != null && p.decisionProvenance().strongestSupport() != null)
                        ? p.decisionProvenance().strongestSupport() : "No supporting evidence recorded.";
                String strongestContradiction = (p.decisionProvenance() != null && p.decisionProvenance().strongestContradiction() != null)
                        ? p.decisionProvenance().strongestContradiction() : "No contradiction recorded.";
                String biggestUnknown = (p.decisionProvenance() != null && p.decisionProvenance().biggestUnknown() != null)
                        ? p.decisionProvenance().biggestUnknown() : "Not recorded.";
                String verdictReason = (p.decisionProvenance() != null && p.decisionProvenance().verdictReason() != null)
                        ? p.decisionProvenance().verdictReason() : "No verdict rationale recorded.";
                String verdict = p.recommendedDecision() != null ? p.recommendedDecision().toUpperCase() : "NOT_RECORDED";

                return new ProjectContext(
                        p.id(),
                        p.name() != null ? p.name() : "Not recorded",
                        p.originalIdea() != null ? p.originalIdea() : "Not recorded",
                        p.targetCustomer() != null ? p.targetCustomer() : "Not recorded",
                        p.stage() != null ? p.stage() : "Not recorded",
                        p.confidence(),
                        verdict,
                        verdictReason,
                        strongestSupport,
                        strongestContradiction,
                        biggestUnknown,
                        hypCount,
                        visitors,
                        signups,
                        conversionRate
                );
        }
        throw new McpInvalidParamsException("Project not found");
    }

    private Map<String, Object> formatTextContent(String text) {
        return Map.of(
                "content", List.of(
                        Map.of("type", "text", "text", text)
                )
        );
    }

    private String requireString(JsonNode node, String fieldName) {
        if (node == null || !node.has(fieldName) || node.get(fieldName).isNull()) {
            throw new McpInvalidParamsException("Missing required parameter: " + fieldName);
        }
        return node.get(fieldName).asText();
    }

    private record ProjectContext(
            String id,
            String name,
            String originalIdea,
            String targetCustomer,
            String stage,
            int confidence,
            String verdict,
            String verdictReason,
            String strongestSupport,
            String strongestContradiction,
            String biggestUnknown,
            int hypothesesCount,
            int visitors,
            int signups,
            String conversionRate
    ) {}

}
