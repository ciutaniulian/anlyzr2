package dev.analyzr.controlplane;

import dev.analyzr.security.AuthenticatedUser;
import jakarta.validation.Valid; import jakarta.validation.constraints.Size;
import org.springframework.http.*; import org.springframework.security.core.annotation.AuthenticationPrincipal; import org.springframework.web.bind.annotation.*;
import java.time.Instant; import java.util.List;

@RestController @RequestMapping("/api/projects/{projectId}/validation-runs")
public class ControlPlaneController {
    public record StartRunRequest(@Size(max=100) String pipelineVersion,@Size(max=100) String provider,@Size(max=200) String model) {}
    public record RunDto(String id,String projectId,String status,int version,String pipelineVersion,String provider,String model,int attemptCount,Instant createdAt,Instant updatedAt) { static RunDto from(ValidationRun r){return new RunDto(r.getId(),r.getProjectId(),r.getStatus(),r.getVersion(),r.getPipelineVersion(),r.getProvider(),r.getModel(),r.getAttemptCount(),r.getCreatedAt(),r.getUpdatedAt());} }
    public record EventDto(String id,String type,String actorType,String actorId,String payload,Instant createdAt) { static EventDto from(RunEvent e){return new EventDto(e.getId(),e.getEventType(),e.getActorType(),e.getActorId(),e.getPayloadJson(),e.getCreatedAt());} }
    public record ArtifactDto(String id,String type,int version,String contentHash,String storageKey,String mediaType,Instant createdAt) { static ArtifactDto from(RunArtifact a){return new ArtifactDto(a.getId(),a.getArtifactType(),a.getVersion(),a.getContentHash(),a.getStorageKey(),a.getMediaType(),a.getCreatedAt());} }
    private final ControlPlaneService service; public ControlPlaneController(ControlPlaneService service){this.service=service;}
    @PostMapping public ResponseEntity<RunDto> start(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@RequestHeader(value="Idempotency-Key",required=false) String key,@RequestBody @Valid StartRunRequest request){return ResponseEntity.status(HttpStatus.ACCEPTED).body(RunDto.from(service.start(user.userId(),projectId,key,request.pipelineVersion(),request.provider(),request.model())));}
    @GetMapping("/{runId}") public RunDto get(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return RunDto.from(service.get(user.userId(),projectId,runId));}
    @GetMapping("/{runId}/events") public List<EventDto> events(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return service.events(user.userId(),projectId,runId).stream().map(EventDto::from).toList();}
    @GetMapping("/{runId}/artifacts") public List<ArtifactDto> artifacts(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return service.artifacts(user.userId(),projectId,runId).stream().map(ArtifactDto::from).toList();}
    @PostMapping("/{runId}/cancel") public RunDto cancel(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return RunDto.from(service.cancel(user.userId(),projectId,runId));}
    @PostMapping("/{runId}/retry") public ResponseEntity<RunDto> retry(@AuthenticationPrincipal AuthenticatedUser user,@PathVariable String projectId,@PathVariable String runId){return ResponseEntity.accepted().body(RunDto.from(service.retry(user.userId(),projectId,runId)));}
}
