package dev.anlyzr.config;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

class SharedRateLimiterTest {
    @Test
    void twoTasksShareTheSameBucketAndRefillOverTime() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:shared-rate-test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("DROP TABLE IF EXISTS shared_rate_buckets");
        jdbc.execute("CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY)");
        for (int i = 0; i < 16; i++) jdbc.update("INSERT INTO shared_rate_locks (id) VALUES (?)", i);
        jdbc.execute("CREATE TABLE shared_rate_buckets (bucket_key VARCHAR(64) PRIMARY KEY, tokens DOUBLE PRECISION NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL)");
        MutableClock clock = new MutableClock();
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(dataSource);
        SharedRateLimiter firstTask = new SharedRateLimiter(jdbc, transactions, clock);
        SharedRateLimiter secondTask = new SharedRateLimiter(jdbc, transactions, clock);

        assertThat(firstTask.consume("general:198.51.100.1", 2).allowed()).isTrue();
        assertThat(secondTask.consume("general:198.51.100.1", 2).allowed()).isTrue();
        SharedRateLimiter.Decision denied = firstTask.consume("general:198.51.100.1", 2);
        assertThat(denied.allowed()).isFalse();
        assertThat(denied.retryAfterSeconds()).isBetween(1L, 30L);
        assertThat(secondTask.consume("cta:198.51.100.1", 2).allowed()).isTrue();

        clock.advanceSeconds(30);
        assertThat(secondTask.consume("general:198.51.100.1", 2).allowed()).isTrue();
        assertThat(firstTask.consume("general:198.51.100.1", 2).allowed()).isFalse();
    }

    @Test
    void concurrentTasksCannotBothSpendTheLastToken() throws Exception {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:shared-rate-race;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY)");
        for (int i = 0; i < 16; i++) jdbc.update("INSERT INTO shared_rate_locks (id) VALUES (?)", i);
        jdbc.execute("CREATE TABLE shared_rate_buckets (bucket_key VARCHAR(64) PRIMARY KEY, tokens DOUBLE PRECISION NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL)");
        DataSourceTransactionManager transactions = new DataSourceTransactionManager(dataSource);
        SharedRateLimiter taskOne = new SharedRateLimiter(jdbc, transactions);
        SharedRateLimiter taskTwo = new SharedRateLimiter(jdbc, transactions);
        CountDownLatch start = new CountDownLatch(1);
        try (var workers = Executors.newFixedThreadPool(2)) {
            Future<Boolean> first = workers.submit(() -> { start.await(); return taskOne.consume("team-invite:198.51.100.42", 1).allowed(); });
            Future<Boolean> second = workers.submit(() -> { start.await(); return taskTwo.consume("team-invite:198.51.100.42", 1).allowed(); });
            start.countDown();
            assertThat((first.get() ? 1 : 0) + (second.get() ? 1 : 0)).isEqualTo(1);
        }
    }

    @Test
    void consumedCapacitySurvivesCallerRollback() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:shared-rate-rollback;MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY)");
        for (int i = 0; i < 16; i++) jdbc.update("INSERT INTO shared_rate_locks (id) VALUES (?)", i);
        jdbc.execute("CREATE TABLE shared_rate_buckets (bucket_key VARCHAR(64) PRIMARY KEY, tokens DOUBLE PRECISION NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL)");
        DataSourceTransactionManager manager = new DataSourceTransactionManager(dataSource);
        SharedRateLimiter limiter = new SharedRateLimiter(jdbc, manager);

        new TransactionTemplate(manager).executeWithoutResult(status -> {
            assertThat(limiter.consume("research:owner", 1).allowed()).isTrue();
            status.setRollbackOnly();
        });

        assertThat(limiter.consume("research:owner", 1).allowed()).isFalse();
    }

    private static class MutableClock extends Clock {
        private Instant instant = Instant.parse("2026-01-01T00:00:00Z");
        void advanceSeconds(long seconds) { instant = instant.plusSeconds(seconds); }
        @Override public ZoneId getZone() { return ZoneId.of("UTC"); }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return instant; }
    }
}
