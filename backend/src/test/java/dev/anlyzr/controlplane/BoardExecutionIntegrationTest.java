package dev.anlyzr.controlplane;

import dev.anlyzr.api.project.AutonomousValidationService;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:board-execution;DB_CLOSE_DELAY=-1;MODE=PostgreSQL"})
@ActiveProfiles("dev")
class BoardExecutionIntegrationTest {
    @Autowired ValidationBoardService board;
    @Autowired BoardTaskCompletionService completion;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired AgentTaskRepository tasks;
    @Autowired ValidationRunRepository runs;
    @Autowired RunArtifactRepository artifacts;
    @Autowired AutonomousValidationService autonomous;

    @ParameterizedTest @ValueSource(ints = {1, 3, 5})
    void preservesInputsAndPassesEarlierFindingsThroughEveryIteration(int iterations) {
        User owner = new User(); owner.setName("Board owner");
        owner.setEmail(java.util.UUID.randomUUID() + "@example.test"); owner.setPassword("test-only");
        owner.setRole("founder"); users.saveAndFlush(owner);
        Project project = new Project(); project.setUserId(owner.getId()); project.setName("Original");
        project.setOriginalIdea("Original Romanian product"); project.setTargetCustomer("Romanian teams");
        projects.saveAndFlush(project);
        ValidationRun run = autonomous.start(owner.getId(), project.getId(), "explore_pivot_options", iterations, "No paid ads");
        List<BoardTaskProvider.TaskContext> seen = new java.util.concurrent.CopyOnWriteArrayList<>();
        BoardTaskProvider provider = (role, idea, customer, context) -> {
            assertThat(idea).isEqualTo("Original Romanian product");
            assertThat(customer).isEqualTo("Romanian teams");
            assertThat(context.goal()).isEqualTo("explore_pivot_options");
            assertThat(context.constraints()).isEqualTo("No paid ads");
            assertThat(context.maxIterations()).isEqualTo(iterations);
            if ("prosecutor".equals(role)) assertThat(context.priorConclusions())
                    .extracting(BoardTaskProvider.Conclusion::role).contains("problem_investigator", "market_investigator");
            if ("judge".equals(role)) assertThat(context.priorConclusions())
                    .extracting(BoardTaskProvider.Conclusion::role).contains("problem_investigator", "prosecutor", "defender");
            if (context.iteration() > 1) assertThat(context.priorConclusions())
                    .anySatisfy(previous -> {
                        assertThat(previous.role()).isEqualTo("judge");
                        assertThat(previous.iteration()).isEqualTo(context.iteration() - 1);
                        assertThat(previous.summary()).contains("saved finding");
                    });
            seen.add(context);
            return new BoardTaskProvider.ProviderResult(new ValidationBoardService.Result(
                    role + " saved finding in round " + context.iteration(), null, null, null, null, null),
                    new ValidationBoardService.Usage(10, 20, 1));
        };
        var worker = new ValidationBoardWorker(board, provider, completion);
        assertThat(worker.processOne()).isTrue();
        project.setOriginalIdea("Edited to a different business"); project.setTargetCustomer("Different customers");
        projects.saveAndFlush(project);
        // A fresh worker must recover the same saved inputs and dependency context.
        assertThat(new ValidationBoardWorker(board, provider, completion).processRun(run.getId())).isTrue();
        assertThat(seen).hasSize(iterations * 10);
        assertThat(tasks.findByRunIdOrderById(run.getId())).hasSize(iterations * 10)
                .allSatisfy(task -> assertThat(task.getStatus()).isEqualTo("completed"));
        assertThat(artifacts.findByRunIdOrderByCreatedAtAsc(run.getId())).hasSize(iterations * 10);
        assertThat(runs.findById(run.getId()).orElseThrow().getStatus()).isEqualTo("completed");
        assertThat(autonomous.forProject(owner.getId(), project.getId()).getFirst().currentIteration()).isEqualTo(iterations);
    }
}
