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
        if (name != null && !name.isBlank()) {
            created = projects.updateProject(userId, created.id(),
                    new UpdateProjectReq(name, originalIdea, targetCustomer, "idea"));
        }
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "differentiation",
                "The proposed approach provides at least a 5x improvement over status-quo alternatives.",
                targetCustomer,
                "What is the single defensible feature that prevents incumbent cloning?", "untested"));
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "willingness_to_pay",
                "Target customers have dedicated budget and are willing to pay sustainably for this outcome.",
                targetCustomer,
                "What is the economic anchor (hours saved, revenue unlocked, or risk reduced) that justifies pricing?", "untested"));
        projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                "channel",
                "Target customers can be reached profitably via outbound cold messaging or developer communities.",
                targetCustomer,
                "Can early qualified leads be acquired for under standard industry CAC thresholds?", "untested"));
        return projects.getProject(userId, created.id());
    }
}
