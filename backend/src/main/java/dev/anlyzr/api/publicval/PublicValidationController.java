package dev.anlyzr.api.publicval;

import dev.anlyzr.api.project.ProjectDtos.PublicValidationPageDto;
import dev.anlyzr.api.project.ProjectService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/public/v")
public class PublicValidationController {

    private final ProjectService projectService;

    public PublicValidationController(ProjectService projectService) {
        this.projectService = projectService;
    }

    public record PublicCtaReq(
            @Size(max = 254, message = "Email must be 254 characters or fewer") String email,
            @Size(max = 255, message = "Name must be 255 characters or fewer") String name,
            @NotBlank(message = "Action is required") @Size(max = 200, message = "Action must be 200 characters or fewer") String action,
            @Size(max = 4000, message = "Notes must be 4000 characters or fewer") String notes
    ) {}

    @GetMapping("/{slug}")
    public ResponseEntity<PublicValidationPageDto> getPage(@PathVariable("slug") String slug) {
        PublicValidationPageDto dto = projectService.getPublicPageBySlug(slug);
        if (dto == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Validation page not found");
        }
        return ResponseEntity.ok(dto);
    }

    @PostMapping("/{slug}/view")
    public ResponseEntity<Map<String, Boolean>> recordPageView(@PathVariable("slug") String slug) {
        projectService.recordPublicPageView(slug);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/{slug}/conversion")
    public ResponseEntity<Map<String, Boolean>> recordCtaSubmission(
            @PathVariable("slug") String slug,
            @Valid @RequestBody PublicCtaReq req
    ) {
        projectService.recordPublicCtaSubmission(slug, req.email(), req.name(), req.action(), req.notes());
        return ResponseEntity.ok(Map.of("success", true));
    }
}
