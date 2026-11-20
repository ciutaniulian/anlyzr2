package dev.anlyzr.mcp;

import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.CreateHypothesisReq;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectDtos.UpdateProjectReq;
import dev.anlyzr.api.project.ProjectService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Creates the project and its initial hypotheses as one durable operation. */
@Service
public class McpIdeaCreationService {
    private final ProjectService projects;

    public McpIdeaCreationService(ProjectService projects) {
        this.projects = projects;
    }

    @Transactional
    public BusinessProjectDto create(String userId, String name, String originalIdea,
                                     String targetCustomer, String category) {
        BusinessProjectDto created = projects.createProject(userId,
                new ProjectDraftReq(originalIdea, targetCustomer, category));
        String resolvedTarget = !ProjectService.isGenericOrBlankAudience(targetCustomer)
                ? targetCustomer.trim()
                : created.targetCustomer();
        if (name != null && !name.isBlank()) {
            created = projects.updateProject(userId, created.id(),
                    new UpdateProjectReq(name, originalIdea, resolvedTarget, "idea"));
        }
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "differentiation",
                "The proposed approach provides at least a 5x improvement over status-quo alternatives.",
                resolvedTarget,
                "What is the single defensible feature that prevents incumbent cloning?", "untested"));
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "willingness_to_pay",
                resolvedTarget + " have dedicated budget and are willing to pay sustainably for this outcome.",
                resolvedTarget,
                "What is the economic anchor (hours saved, revenue unlocked, or risk reduced) that justifies pricing?", "untested"));
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "channel",
                resolvedTarget + " can be reached profitably via outbound cold messaging or developer communities.",
                resolvedTarget,
                "Can early qualified leads be acquired for under standard industry CAC thresholds?", "untested"));
        return projects.getProject(userId, created.id());
    }
}
