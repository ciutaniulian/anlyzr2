package dev.analyzr.api.publicval;

import dev.analyzr.api.project.ProjectDtos.PublicValidationPageDto;
import dev.analyzr.api.project.ProjectService;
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
            String email,
            String name,
            String action,
            String notes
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
            @RequestBody PublicCtaReq req
    ) {
        projectService.recordPublicCtaSubmission(slug, req.email(), req.name(), req.action(), req.notes());
        return ResponseEntity.ok(Map.of("success", true));
    }
}
