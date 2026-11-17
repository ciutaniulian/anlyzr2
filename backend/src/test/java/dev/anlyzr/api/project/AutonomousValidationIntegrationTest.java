package dev.anlyzr.api.project;

import dev.anlyzr.controlplane.AgentTaskRepository;
import dev.anlyzr.controlplane.RunArtifact;
import dev.anlyzr.controlplane.RunArtifactRepository;
import dev.anlyzr.controlplane.ValidationRun;
import dev.anlyzr.controlplane.ValidationRunRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "anlyzr.board.rate-limit.max-starts=10",
        "spring.datasource.url=jdbc:h2:mem:autonomous-integration;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class AutonomousValidationIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ValidationRunRepository runs;
    @Autowired AgentTaskRepository tasks;
    @Autowired RunArtifactRepository artifacts;
    @Autowired JwtUtil jwt;
    @Autowired PasswordEncoder passwords;
    @Autowired AutonomousValidationService autonomous;

    @Test
    void completedRunProjectsSavedBoardConclusionAndNextExperiment() throws Exception {
        User owner = user("summary-owner");
        Project project = project(owner);
        ValidationRun run = autonomous.start(owner.getId(), project.getId(), "validate_current_idea", 1, null);
        run.setStatus("completed");
        runs.saveAndFlush(run);

        RunArtifact judge = new RunArtifact();
        judge.setRunId(run.getId());
        judge.setArtifactType("judge.result");
        judge.setContentJson("{\"summary\":\"Test paid demand before building\",\"criticalAssumptions\":[\"Buyer budget is unknown\"]}");
        artifacts.save(judge);
        RunArtifact designer = new RunArtifact();
        designer.setRunId(run.getId());
        designer.setArtifactType("experiment_designer.result");
        designer.setContentJson("{\"experiments\":[{\"method\":\"Run a paid pilot with five buyers\"}]}");
        artifacts.saveAndFlush(designer);

        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autonomousRuns[0].summary").value("Test paid demand before building"))
                .andExpect(jsonPath("$.autonomousRuns[0].unresolvedRisk").value("Buyer budget is unknown"))
                .andExpect(jsonPath("$.autonomousRuns[0].recommendedNextExperiment").value("Run a paid pilot with five buyers"));
    }

    @Test
    void simultaneousDirectStartsReturnOneActiveBoard() throws Exception {
        User owner = user("concurrent-owner");
        Project project = project(owner);
        CountDownLatch start = new CountDownLatch(1);
        try (var callers = Executors.newFixedThreadPool(2)) {
            Future<ValidationRun> first = callers.submit(() -> {
                start.await();
                return autonomous.start(owner.getId(), project.getId(), "validate_current_idea", 1, null);
            });
            Future<ValidationRun> second = callers.submit(() -> {
                start.await();
                return autonomous.start(owner.getId(), project.getId(), "validate_current_idea", 1, null);
            });
            start.countDown();
            ValidationRun firstRun = first.get();
            ValidationRun secondRun = second.get();
            assertThat(secondRun.getId()).isEqualTo(firstRun.getId());
            assertThat(runs.findByProjectIdAndUserIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(
                    project.getId(), owner.getId())).hasSize(1);
            assertThat(tasks.findByRunIdOrderById(firstRun.getId())).hasSize(10);
        }
    }

    @Test
    void startsDurableQueuedRunAndProjectsItAfterRefresh() throws Exception {
        User owner = user("owner");
        Project project = project(owner);
        String bearer = bearer(owner);
        String path = "/api/projects/" + project.getId() + "/autonomous/start";
        String body = "{\"goal\":\"validate_current_idea\",\"maxIterations\":3,\"constraints\":\"No paid ads\"}";

        mvc.perform(post(path).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.autonomousRuns[0].status").value("queued"))
                .andExpect(jsonPath("$.autonomousRuns[0].goal").value("validate_current_idea"))
                .andExpect(jsonPath("$.autonomousRuns[0].maxIterations").value(3))
                .andExpect(jsonPath("$.autonomousRuns[0].constraints").value("No paid ads"))
                .andExpect(jsonPath("$.autonomousRuns[0].currentIteration").value(0))
                .andExpect(jsonPath("$.autonomousRuns[0].evidenceStatus").value("unverified"))
                .andExpect(jsonPath("$.autonomousRuns[0].branchIds").isEmpty());

        ValidationRun run = runs.findByProjectIdAndUserIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(project.getId(), owner.getId()).get(0);
        assertThat(run.getStatus()).isEqualTo("queued");
        assertThat(tasks.findByRunIdOrderById(run.getId())).hasSize(10);

        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autonomousRuns[0].id").value(run.getId()))
                .andExpect(jsonPath("$.autonomousRuns[0].status").value("queued"));

        mvc.perform(post(path).header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.autonomousRuns[0].id").value(run.getId()));
        assertThat(runs.findByProjectIdAndUserIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(project.getId(), owner.getId())).hasSize(1);

        run.setStatus("failed");
        runs.saveAndFlush(run);
        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.autonomousRuns[0].status").value("failed"));
    }

    @Test
    void rejectsForeignProjectAndInvalidGoalWithoutQueueing() throws Exception {
        User owner = user("owner");
        User stranger = user("stranger");
        Project project = project(owner);
        String path = "/api/projects/" + project.getId() + "/autonomous/start";

        mvc.perform(post(path).header("Authorization", bearer(stranger)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"goal\":\"validate_current_idea\",\"maxIterations\":1}"))
                .andExpect(status().isNotFound());
        mvc.perform(post(path).header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"goal\":\"invented\",\"maxIterations\":1}"))
                .andExpect(status().isBadRequest());
        assertThat(runs.findByProjectIdAndUserIdAndAutonomousGoalIsNotNullOrderByCreatedAtDesc(project.getId(), owner.getId())).isEmpty();
    }

    @Test
    void marketingIterationPersistsAsDraftWithoutClaimingResults() throws Exception {
        User owner = user("marketing-owner");
        User stranger = user("marketing-stranger");
        Project project = project(owner);
        String path = "/api/projects/" + project.getId() + "/marketing-iterations";
        String body = "{\"headline\":\"Reduce manual work\",\"newHypothesis\":\"Finance teams prefer a concise pitch\","
                + "\"channel\":\"Outbound email\",\"expectedEffect\":\"More qualified replies\"}";

        mvc.perform(post(path).header("Authorization", bearer(stranger)).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());
        mvc.perform(post(path).header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"headline\":\"Missing hypothesis\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(path).header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.marketingIterations[0].headline").value("Reduce manual work"))
                .andExpect(jsonPath("$.marketingIterations[0].performance").value("Not measured"))
                .andExpect(jsonPath("$.experiments[0].status").value("draft"));

        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.marketingIterations[0].newHypothesis").value("Finance teams prefer a concise pitch"))
                .andExpect(jsonPath("$.marketingIterations[0].conclusion").value("Draft experiment: set measurement thresholds before starting."));
    }

    @Test
    void icpStartsWithOnlyUserStatedContextAndPersistsPartialUpdates() throws Exception {
        User owner = user("icp-owner");
        User stranger = user("icp-stranger");
        Project project = project(owner);
        project.setGeography("Romania");
        projects.saveAndFlush(project);
        String path = "/api/projects/" + project.getId() + "/icp";

        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.icp.geography").value("Romania"))
                .andExpect(jsonPath("$.icp.buyerRole").value("Teams"))
                .andExpect(jsonPath("$.icp.industries").isNotEmpty())
                .andExpect(jsonPath("$.icp.companySize").isNotEmpty())
                .andExpect(jsonPath("$.icp.revenueRange").isNotEmpty())
                .andExpect(jsonPath("$.icp.likelyPain").isNotEmpty());

        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(path)
                .header("Authorization", bearer(stranger)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"companySize\":\"10-50\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch(path)
                .header("Authorization", bearer(owner)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"companySize\":\"10-50\",\"triggerSignals\":[\"Hiring finance lead\"],\"likelyPain\":\"Owner-stated bottleneck\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.icp.companySize").value("10-50"))
                .andExpect(jsonPath("$.icp.triggerSignals[0]").value("Hiring finance lead"))
                .andExpect(jsonPath("$.icp.likelyPain").value("Owner-stated bottleneck"));

        mvc.perform(get("/api/projects/" + project.getId()).header("Authorization", bearer(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.icp.companySize").value("10-50"))
                .andExpect(jsonPath("$.icp.geography").value("Romania"));
    }

    private User user(String label) {
        User user = new User();
        user.setName(label);
        user.setEmail(label + "." + java.util.UUID.randomUUID() + "@example.org");
        user.setPassword(passwords.encode("password123"));
        user.setRole("founder");
        return users.save(user);
    }

    private Project project(User owner) {
        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Autonomous Test");
        project.setOriginalIdea("A test business");
        project.setTargetCustomer("Teams");
        return projects.save(project);
    }

    private String bearer(User user) {
        return "Bearer " + jwt.generateToken(user.getId(), user.getEmail());
    }
}
