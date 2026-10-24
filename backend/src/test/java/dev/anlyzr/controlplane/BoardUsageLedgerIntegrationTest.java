package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("dev")
class BoardUsageLedgerIntegrationTest {
    @Autowired BoardUsageLedger ledger;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ValidationRunRepository runs;
    @Autowired JdbcTemplate jdbc;

    @Test
    void recordsBoardRoleProviderAndModelWithoutColumnOverflow() {
        User user = new User();
        user.setEmail("ledger." + System.nanoTime() + "@example.test");
        user.setName("Ledger test");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = users.saveAndFlush(user);

        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Ledger project");
        project.setOriginalIdea("Test an idea");
        project.setTargetCustomer("Teams");
        project = projects.saveAndFlush(project);

        ValidationRun run = new ValidationRun();
        run.setUserId(user.getId());
        run.setProjectId(project.getId());
        run.setStatus("running");
        run.setPipelineVersion("validation-board-v1");
        run.setIdempotencyKey("ledger-test-" + System.nanoTime());
        run = runs.saveAndFlush(run);

        AgentTask task = new AgentTask();
        task.setRole("economics_investigator");
        task.setProvider("local");
        task.setModel("unspecified");
        ledger.record(new ValidationBoardService.WorkerTask(run, task),
                new ValidationBoardService.Usage(10, 20, 1));

        String entryType = jdbc.queryForObject(
                "SELECT entry_type FROM usage_ledger WHERE run_id = ?", String.class, run.getId());
        assertThat(entryType).isEqualTo("validation_board:economics_investigator:local:unspecified");

        task.setRole("r".repeat(100));
        task.setProvider("p".repeat(100));
        task.setModel("m".repeat(200));
        ledger.record(new ValidationBoardService.WorkerTask(run, task),
                new ValidationBoardService.Usage(10, 20, 1));
        Integer longest = jdbc.queryForObject(
                "SELECT MAX(LENGTH(entry_type)) FROM usage_ledger WHERE run_id = ?", Integer.class, run.getId());
        assertThat(longest).isEqualTo(419);
    }
}
