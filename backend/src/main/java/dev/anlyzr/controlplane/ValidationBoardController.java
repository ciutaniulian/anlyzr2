package dev.anlyzr.controlplane;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/projects/{projectId}/validation-board-runs")
public class ValidationBoardController {
    private final ValidationBoardService service; private final BoardQueuePublisher queue;
    public ValidationBoardController(ValidationBoardService service, BoardQueuePublisher queue) { this.service = service; this.queue=queue; }
    public record StartRequest(String provider,String model) {}
    public record CompleteRequest(@Valid @NotBlank String summary,List<ValidationBoardService.ClaimInput> claims,List<ValidationBoardService.EvidenceInput> evidence,List<ValidationBoardService.ArgumentInput> arguments,List<String> criticalAssumptions,List<ValidationBoardService.ExperimentInput> experiments,long inputTokens,long outputTokens,long latencyMs) {}
    public record RunDto(String id,String status,String provider,String model,Instant createdAt){static RunDto of(ValidationRun r){return new RunDto(r.getId(),r.getStatus(),r.getProvider(),r.getModel(),r.getCreatedAt());}}
    public record TaskDto(String id,String role,String phase,String status,int attemptCount,long inputTokens,long outputTokens,long latencyMs,String errorCode,String errorMessage,int iteration){static TaskDto of(AgentTask t){return new TaskDto(t.getId(),t.getRole(),t.getPhase(),t.getStatus(),t.getAttemptCount(),t.getInputTokens(),t.getOutputTokens(),t.getLatencyMs(),t.getErrorCode(),t.getErrorMessage(),t.getIteration());}}
    public record ArtifactDto(String id,String taskId,String type,String content,String provenance,Instant createdAt){static ArtifactDto of(RunArtifact a){return new ArtifactDto(a.getId(),a.getTaskId(),a.getArtifactType(),a.getContentJson(),a.getProvenanceJson(),a.getCreatedAt());}}
    public record ArgumentDto(String id,String kind,String statement,String status,String evidence,Instant createdAt){static ArgumentDto of(ValidationBoardArgument a){return new ArgumentDto(a.getId(),a.getKind(),a.getStatement(),a.getStatus(),a.getEvidenceJson(),a.getCreatedAt());}}
    public record SnapshotDto(List<TaskDto> tasks,List<ArtifactDto> artifacts,List<ArgumentDto> arguments) { static SnapshotDto of(ValidationBoardService.Snapshot s){return new SnapshotDto(s.tasks().stream().map(TaskDto::of).toList(),s.artifacts().stream().map(ArtifactDto::of).toList(),s.arguments().stream().map(ArgumentDto::of).toList());}}
    @PostMapping public ResponseEntity<RunDto> start(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@RequestHeader(value="Idempotency-Key",required=false) String key,@RequestBody StartRequest body){ValidationRun run=service.start(user.userId(),projectId,key,body.provider(),body.model());queue.publish(run.getId());return ResponseEntity.status(HttpStatus.ACCEPTED).body(RunDto.of(run));}
    @PostMapping("/{runId}/tasks/claim") public ResponseEntity<TaskDto> claim(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return service.claim(user.userId(),projectId,runId).map(t->ResponseEntity.ok(TaskDto.of(t))).orElseGet(()->ResponseEntity.noContent().build());}
    @PostMapping("/{runId}/tasks/{taskId}/complete") @ResponseStatus(HttpStatus.NO_CONTENT) public void complete(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId,@PathVariable String taskId,@RequestBody @Valid CompleteRequest body){service.complete(user.userId(),projectId,runId,taskId,new ValidationBoardService.Result(body.summary(),body.claims(),body.evidence(),body.arguments(),body.criticalAssumptions(),body.experiments()),new ValidationBoardService.Usage(body.inputTokens(),body.outputTokens(),body.latencyMs()));}
    @GetMapping("/latest") public ResponseEntity<SnapshotDto> latest(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId){return service.latest(user.userId(),projectId).map(x -> ResponseEntity.ok(SnapshotDto.of(x.snapshot()))).orElseGet(() -> ResponseEntity.noContent().build());}
    @GetMapping("/{runId}") public SnapshotDto snapshot(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return SnapshotDto.of(service.snapshot(user.userId(),projectId,runId));}
}
