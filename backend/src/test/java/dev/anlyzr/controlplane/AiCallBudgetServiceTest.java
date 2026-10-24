package dev.anlyzr.controlplane;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.*;

class AiCallBudgetServiceTest {
    private JdbcTemplate jdbc;
    private AiCallBudgetService service;
    private MockEnvironment environment;

    @BeforeEach void setup() {
        var dataSource = new DriverManagerDataSource("jdbc:h2:mem:" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1;MODE=PostgreSQL", "sa", "");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V47__private_ai_budget.sql")).execute(dataSource);
        jdbc = new JdbcTemplate(dataSource);
        environment = new MockEnvironment().withProperty("anlyzr.ai.max-calls", "1");
        service = new AiCallBudgetService(jdbc, environment, new DataSourceTransactionManager(dataSource));
    }

    @Test void parallelCallsCannotReserveTheSameLastAllowance() throws Exception {
        var ready = new CountDownLatch(2);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Boolean> call = () -> {
                ready.countDown();
                if (!start.await(5, TimeUnit.SECONDS)) throw new AssertionError("start timed out");
                try { service.begin("bedrock", "model", 100, 100, 0); return true; }
                catch (ResponseStatusException exhausted) { assertThat(exhausted.getStatusCode().value()).isEqualTo(429); return false; }
            };
            var first = pool.submit(call);
            var second = pool.submit(call);
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            assertThat(java.util.List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(true, false);
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_usage", Integer.class)).isEqualTo(1);
    }

    @Test void unknownFailuresStillConsumeAllowance() {
        String id = service.begin("bedrock", "model", 100, 100, 0);
        service.fail(id);
        assertThatThrownBy(() -> service.begin("bedrock", "model", 100, 100, 0)).isInstanceOf(ResponseStatusException.class);
        assertThat(jdbc.queryForObject("SELECT status FROM ai_call_usage WHERE id = ?", String.class, id)).isEqualTo("unknown");
    }

    @Test void completedUsageSurvivesCallerRollbackAndCannotBeReplacedByFailure() {
        var outer = new org.springframework.transaction.support.TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
        String id = outer.execute(status -> {
            String attempt = service.begin("bedrock", "model", 100, 100, 1);
            service.complete(attempt, 27, 8, 1, true);
            status.setRollbackOnly();
            return attempt;
        });
        service.fail(id);
        assertThat(jdbc.queryForObject("SELECT input_tokens FROM ai_call_usage WHERE id = ?", Long.class, id)).isEqualTo(27L);
        assertThat(jdbc.queryForObject("SELECT status FROM ai_call_usage WHERE id = ?", String.class, id)).isEqualTo("completed");
    }

    @Test void persistentPauseBlocksEveryProvider() {
        jdbc.update("UPDATE ai_call_budget SET paused = TRUE WHERE id = 1");
        assertThatThrownBy(() -> service.begin("bedrock", "research-model", 100, 100, 1)).isInstanceOf(ResponseStatusException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_usage", Integer.class)).isZero();
    }

    @Test void concurrencySlotReturnsAfterCompletionButNotTotalBudget() {
        environment.withProperty("anlyzr.ai.max-calls", "3").withProperty("anlyzr.ai.max-concurrent-calls", "1");
        String first = service.begin("bedrock", "board", 100, 100, 0);
        assertThatThrownBy(() -> service.begin("bedrock", "research", 100, 100, 1)).isInstanceOf(ResponseStatusException.class);
        service.complete(first, 10, 5, 0, true);
        assertThatCode(() -> service.begin("bedrock", "research", 100, 100, 1)).doesNotThrowAnyException();
    }

    @Test void rejectsOversizedInputsBeforeAnyReservation() {
        assertThatThrownBy(() -> service.begin("bedrock", "model", 30001, 100, 0)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.begin("bedrock", "model", 100, 8193, 0)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.begin("bedrock", "model", 100, 100, 2)).isInstanceOf(ResponseStatusException.class);
    }
}
