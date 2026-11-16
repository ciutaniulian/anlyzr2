package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.*;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.swot.SwotService;
import dev.anlyzr.controlplane.BoardQueuePublisher;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.controlplane.ValidationRun;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class McpToolRegistry {
    private final ProjectService projectService;
    private final ValidationBoardService boardService;
    private final BoardQueuePublisher boardQueue;
    private final McpIdeaCreationService ideaCreation;
    private final TeamAccessService teamAccess;
    private final ObjectMapper objectMapper;
    private final SwotService swot;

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
        tools.add(Map.of(
                "name", "anlyzr_validate_hypothesis",
                "description", "Queues a durable validation board run for an accessible project and returns its run ID and current status.",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "projectId", Map.of("type", "string", "description", "Project ID to validate"),
                                "provider", Map.of("type", "string", "description", "Must match the provider configured on this server; omit to use that provider")
                        ),
                        "required", List.of("projectId")
                )
        ));

        // 3. anlyzr_get_verdict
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
        tools.add(Map.of(
                "name", "anlyzr_create_idea",
                "description", "Initializes a new business concept, decomposing assumptions into 4 testable hypotheses (customer_problem, differentiation, willingness_to_pay, channel).",
                "inputSchema", Map.of(
                        "type", "object",
                        "properties", Map.of(
                                "name", Map.of("type", "string", "description", "The name of the product or startup idea"),
                                "originalIdea", Map.of("type", "string", "description", "A concise statement of problem, solution, and core value proposition"),
                                "targetCustomer", Map.of("type", "string", "description", "The initial ideal customer profile (ICP) or audience"),
                                "businessCategory", Map.of("type", "string", "description", "Business category e.g. 'b2b_saas', 'developer_tool', 'marketplace'")
                        ),
                        "required", List.of("name", "originalIdea", "targetCustomer")
                )
        ));

        // 6. anlyzr_branch_pivot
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

        // 7. anlyzr_export_build_spec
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
                Set.of("anlyzr_validate_hypothesis", "anlyzr_run_board_critique", "anlyzr_create_idea", "anlyzr_branch_pivot", "anlyzr_save_swot_entry", "anlyzr_delete_swot_entry")
                        .contains(toolName)) {
            return Map.of("isError", true, "content", List.of(Map.of("type", "text", "text", "MCP write scope required")));
        }
        if (Set.of("anlyzr_inspect_project", "anlyzr_validate_hypothesis", "anlyzr_run_board_critique",
                "anlyzr_stream_analysis", "anlyzr_get_verdict", "anlyzr_branch_pivot",
                "anlyzr_export_build_spec").contains(toolName)) {

            teamAccess.requireProject(userId, requireString(arguments, "projectId"));
            TeamPermission permission = switch (toolName) {
                case "anlyzr_validate_hypothesis", "anlyzr_run_board_critique" -> TeamPermission.BOARD_RUN;
                case "anlyzr_branch_pivot" -> TeamPermission.PROJECT_WRITE;
                default -> TeamPermission.PROJECT_READ;
            };
            if (permission != TeamPermission.PROJECT_READ) {
                teamAccess.requireProject(userId, requireString(arguments, "projectId"), permission);
            }
        }
        return switch (toolName) {
            case "anlyzr_inspect_project" -> executeInspectProject(userId, arguments);
            case "anlyzr_validate_hypothesis", "anlyzr_run_board_critique" -> executeValidateHypothesis(userId, arguments);
            case "anlyzr_stream_analysis" -> executeStreamAnalysis(userId, session, arguments);
            case "anlyzr_get_verdict" -> executeGetVerdict(userId, arguments);
            case "anlyzr_create_idea" -> executeCreateIdea(userId, arguments);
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
        if (!isValidationAvailable()) {
            throw new IllegalStateException("Validation board is not configured for processing");
        }
        String provider = args.has("provider") ? args.get("provider").asText(configuredBoardProvider) : configuredBoardProvider;
        if (!configuredBoardProvider.equals(provider)) {
            throw new McpInvalidParamsException("Requested provider is unavailable: " + provider);
        }
        resolveProject(userId, projectId);
        ValidationRun run = boardService.start(userId, projectId, UUID.randomUUID().toString(), provider, null);
        boardQueue.publish(run.getId());
        return formatTextContent(objectMapper.writeValueAsString(Map.of(
                "runId", run.getId(), "status", run.getStatus(), "provider", provider,
                "message", "Validation board run queued. Retrieve its result after processing completes."
        )));
    }

    private Map<String, Object> executeStreamAnalysis(String userId, McpSession session, JsonNode args) throws Exception {
        String projectId = requireString(args, "projectId");
        resolveProject(userId, projectId);
        return Map.of("isError", true, "content", List.of(Map.of("type", "text", "text",
                "Live board progress streaming is unavailable. Use the validation board run API to inspect durable status.")));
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

        BusinessProjectDto created = ideaCreation.create(userId, name, originalIdea, targetCustomer, category);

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
