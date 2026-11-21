package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.AutonomousRunDto;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.controlplane.AgentTask;
import dev.anlyzr.controlplane.AgentTaskRepository;
import dev.anlyzr.controlplane.BoardQueuePublisher;
import dev.anlyzr.controlplane.RunArtifact;
import dev.anlyzr.controlplane.RunArtifactRepository;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.controlplane.ValidationRun;
import dev.anlyzr.controlplane.ValidationRunRepository;
import dev.anlyzr.domain.project.ProjectRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Projects the durable board queue into the autonomous workflow contract. */
@Service
public class AutonomousValidationService {
    private final ValidationBoardService board;
    private final ValidationRunRepository runs;
    private final AgentTaskRepository tasks;
    private final RunArtifactRepository artifacts;
    private final ObjectMapper json;
    private final BoardQueuePublisher queue;
    private final TeamAccessService teamAccess;
    private final ProjectRepository projects;
    private final TransactionTemplate starts;

    @org.springframework.beans.factory.annotation.Autowired
    public AutonomousValidationService(ValidationBoardService board, ValidationRunRepository runs,
                                       AgentTaskRepository tasks, BoardQueuePublisher queue, TeamAccessService teamAccess,
                                       ProjectRepository projects, PlatformTransactionManager transactions,
                                       RunArtifactRepository artifacts, ObjectMapper json) {
        this.board = board;
        this.runs = runs;
        this.tasks = tasks;
        this.artifacts = artifacts;
        this.json = json;
        this.queue = queue;
        this.teamAccess = teamAccess;
        this.projects = projects;
        this.starts = new TransactionTemplate(transactions);
    }

    public AutonomousValidationService(ValidationBoardService board, ValidationRunRepository runs,
                                       AgentTaskRepository tasks, BoardQueuePublisher queue) {
        this.board = board;
        this.runs = runs;
        this.tasks = tasks;
        this.artifacts = null;
        this.json = null;
        this.queue = queue;
        this.teamAccess = null;
        this.projects = null;
        this.starts = null;
    }

    public ValidationRun start(String userId, String projectId, String goal, int maxIterations, String constraints) {
        StartResult result = starts == null
                ? startLocked(userId, projectId, goal, maxIterations, constraints)
                : starts.execute(status -> startLocked(userId, projectId, goal, maxIterations, constraints));
        if (result.created()) queue.publish(result.run().getId());
        return result.run();
    }

    private StartResult startLocked(String userId, String projectId, String goal, int maxIterations, String constraints) {
        if (teamAccess != null) teamAccess.requireProject(userId, projectId, dev.anlyzr.api.team.TeamPermission.BOARD_RUN);
        board.requireStartAvailable();
        // Serialize starts for this project across backend instances before reading active runs.
        if (projects != null) projects.findByIdForUpdate(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        // Repeated clicks return the active durable run instead of starting duplicate boards.
        ValidationRun active = runs.findByProjectIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(projectId)
                .stream().filter(run -> Set.of("queued", "running").contains(run.getStatus())).findFirst().orElse(null);
        if (active != null) return new StartResult(active, false);

        ValidationRun run = board.startAutonomous(userId, projectId, goal, maxIterations, constraints);
        return new StartResult(run, true);
    }

    private record StartResult(ValidationRun run, boolean created) {}

    public List<AutonomousRunDto> forProject(String userId, String projectId) {
        if (teamAccess != null) teamAccess.requireProject(userId, projectId);
        List<ValidationRun> projectRuns = runs.findByProjectIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(projectId)
                .stream().limit(20).toList();
        if (projectRuns.isEmpty()) {
            return List.of();
        }
        List<String> runIds = projectRuns.stream().map(ValidationRun::getId).toList();
        Map<String, List<AgentTask>> tasksByRunId = tasks.findByRunIdInOrderById(runIds).stream()
                .collect(Collectors.groupingBy(AgentTask::getRunId));
        Map<String, List<RunArtifact>> artifactsByRunId = artifacts == null ? Map.of()
                : artifacts.findByRunIdInOrderByCreatedAtAsc(runIds).stream()
                        .collect(Collectors.groupingBy(RunArtifact::getRunId));

        return projectRuns.stream().map(run -> toDto(run,
                tasksByRunId.getOrDefault(run.getId(), List.of()),
                artifactsByRunId.getOrDefault(run.getId(), List.of()))).toList();
    }

    public Map<String, List<AutonomousRunDto>> forProjects(Collection<String> projectIds) {
        if (projectIds == null || projectIds.isEmpty()) {
            return Map.of();
        }
        List<ValidationRun> allRuns = runs.findByProjectIdInAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(projectIds);
        if (allRuns == null || allRuns.isEmpty()) {
            return Map.of();
        }
        Map<String, List<ValidationRun>> runsByProject = allRuns.stream()
                .collect(Collectors.groupingBy(ValidationRun::getProjectId));
        List<ValidationRun> boundedRuns = runsByProject.values().stream()
                .flatMap(list -> list.stream().limit(20))
                .toList();
        List<String> runIds = boundedRuns.stream().map(ValidationRun::getId).toList();
        Map<String, List<AgentTask>> tasksByRunId = tasks.findByRunIdInOrderById(runIds).stream()
                .collect(Collectors.groupingBy(AgentTask::getRunId));
        Map<String, List<RunArtifact>> artifactsByRunId = artifacts == null ? Map.of()
                : artifacts.findByRunIdInOrderByCreatedAtAsc(runIds).stream()
                        .collect(Collectors.groupingBy(RunArtifact::getRunId));

        return boundedRuns.stream()
                .map(run -> toDto(run,
                        tasksByRunId.getOrDefault(run.getId(), List.of()),
                        artifactsByRunId.getOrDefault(run.getId(), List.of())))
                .collect(Collectors.groupingBy(AutonomousRunDto::projectId));
    }

    private AutonomousRunDto toDto(ValidationRun run) {
        List<AgentTask> runTasks = tasks.findByRunIdOrderById(run.getId());
        List<RunArtifact> runArtifacts = ("completed".equals(run.getStatus()) && artifacts != null)
                ? artifacts.findByRunIdOrderByCreatedAtAsc(run.getId())
                : List.of();
        return toDto(run, runTasks, runArtifacts);
    }

    private AutonomousRunDto toDto(ValidationRun run, List<AgentTask> allRunTasks, List<RunArtifact> runArtifacts) {
        int currentIteration = allRunTasks.stream().filter(task -> !"queued".equals(task.getStatus()))
                .mapToInt(AgentTask::getIteration).max().orElse(0);
        List<AgentTask> runTasks = allRunTasks.stream().filter(task -> task.getIteration() == Math.max(1, currentIteration)).toList();
        String stage = "decomposition";
        if (runTasks.stream().anyMatch(task -> Set.of("problem_investigator", "icp_investigator", "market_investigator",
                "competitive_investigator", "distribution_investigator", "economics_investigator").contains(task.getRole())
                && !"queued".equals(task.getStatus()))) stage = "research";
        if (runTasks.stream().anyMatch(task -> Set.of("prosecutor", "defender").contains(task.getRole())
                && !"queued".equals(task.getStatus()))) stage = "stress_test";
        if (runTasks.stream().anyMatch(task -> Set.of("judge", "experiment_designer").contains(task.getRole())
                && !"queued".equals(task.getStatus()))) stage = "decision";
        if ("completed".equals(run.getStatus())) stage = "decision";

        String summary = null;
        String unresolvedRisk = null;
        String nextExperiment = null;
        if ("completed".equals(run.getStatus()) && artifacts != null && runArtifacts != null && json != null) {
            for (var artifact : runArtifacts) {
                if (artifact.getContentJson() == null) continue;
                try {
                    JsonNode result = json.readTree(artifact.getContentJson());
                    if ("judge.result".equals(artifact.getArtifactType())) {
                        summary = nonblank(result.path("summary").asText(null));
                        JsonNode assumptions = result.path("criticalAssumptions");
                        if (assumptions.isArray() && !assumptions.isEmpty())
                            unresolvedRisk = nonblank(assumptions.get(0).asText(null));
                    } else if ("experiment_designer.result".equals(artifact.getArtifactType())) {
                        JsonNode experiments = result.path("experiments");
                        if (experiments.isArray() && !experiments.isEmpty())
                            nextExperiment = nonblank(experiments.get(0).path("method").asText(null));
                    }
                } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {
                    // Historical malformed artifacts must not make the project unreadable.
                }
            }
        }

        return new AutonomousRunDto(run.getId(), run.getProjectId(), run.getStatus(), run.getAutonomousGoal(),
                run.getAutonomousMaxIterations() == null ? 1 : run.getAutonomousMaxIterations(),
                run.getAutonomousConstraints(), currentIteration, stage,
                run.getCreatedAt().toString(), run.getCompletedAt() == null ? null : run.getCompletedAt().toString(),
                List.of(), summary, unresolvedRisk,
                "failed".equals(run.getStatus()) ? "Review the validation board task failure before retrying." : null,
                null, nextExperiment, "unverified");
    }

    private static String nonblank(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
