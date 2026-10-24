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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;

@Testcontainers(disabledWithoutDocker = true)
@ActiveProfiles("dev")
@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false", "anlyzr.board.limits.max-concurrent-runs=1",
        "anlyzr.ai.max-calls=1", "anlyzr.ai.max-concurrent-calls=1"})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class PrivateAiPostgresIntegrationTest {
    @Container static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");
    @DynamicPropertySource static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        properties.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
    }
    @Autowired AiCallBudgetService budget;
    @Autowired ValidationBoardService board;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired JdbcTemplate jdbc;

    @Test void sharedPaidCallAllowanceIsAtomicOnPostgres() throws Exception {
        assertOnlyOneAdmitted(() -> budget.begin("bedrock", "test-model", 100, 100, 0));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_usage", Integer.class)).isEqualTo(1);
    }

    @Test void differentWorkspacesCannotExceedOneBoardSlot() throws Exception {
        Project first = project();
        Project second = project();
        var index = new java.util.concurrent.atomic.AtomicInteger();
        assertOnlyOneAdmitted(() -> {
            Project selected = index.getAndIncrement() == 0 ? first : second;
            return board.start(selected.getUserId(), selected.getId(), UUID.randomUUID().toString(), null, null).getId();
        });
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM validation_runs WHERE status IN ('queued','running')", Integer.class)).isEqualTo(1);
    }

    private Project project() {
        User user = new User();
        user.setName("Private tester"); user.setEmail(UUID.randomUUID() + "@example.invalid"); user.setPassword("not-used-by-test");
        users.saveAndFlush(user);
        Project project = new Project();
        project.setUserId(user.getId()); project.setName("Concurrency test"); project.setOriginalIdea("Test safe admission"); project.setTargetCustomer("Testers");
        return projects.saveAndFlush(project);
    }

    private void assertOnlyOneAdmitted(java.util.concurrent.Callable<String> action) throws Exception {
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Boolean> call = () -> {
                ready.countDown();
                if (!start.await(10, TimeUnit.SECONDS)) throw new AssertionError("start timeout");
                try { action.call(); return true; }
                catch (ResponseStatusException error) { assertThat(error.getStatusCode().value()).isEqualTo(429); return false; }
            };
            var a = pool.submit(call); var b = pool.submit(call);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue(); start.countDown();
            assertThat(java.util.List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS))).containsExactlyInAnyOrder(true, false);
        }
    }
}
