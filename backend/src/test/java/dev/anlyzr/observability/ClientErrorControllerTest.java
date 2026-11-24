package dev.anlyzr.observability;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import dev.anlyzr.common.GlobalExceptionHandler;
import dev.anlyzr.config.RateLimitFilter;
import dev.anlyzr.config.SharedRateLimiter;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ClientErrorControllerTest {

    @Test
    void returns204IncrementsMetricAndScrubsPiiFromStructuredErrorLog() throws Exception {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        OperationalMetricsService metrics = new OperationalMetricsService(registry);
        ClientErrorController controller = new ClientErrorController(metrics);
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(metrics))
                .build();

        Logger logger = (Logger) LoggerFactory.getLogger(ClientErrorController.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);

        try {
            String payload = """
                    {
                      "route": "/reset-password?token=supersecret123&email=alice@example.com",
                      "message": "Auth failed for user@example.com with Bearer eyJhbGciOiJIUzI1NiJ9.abc.xyz",
                      "stack": "Error: boom\\n    at App (app.tsx:10)\\n    at https://app.anlyzr.dev/cb?api_key=key123",
                      "componentStack": "in ErrorBoundary\\n    in App"
                    }
                    """;

            mockMvc.perform(post("/api/client-errors")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isNoContent());

            assertThat(registry.get("FrontendError").counter().count()).isEqualTo(1.0);
            assertThat(appender.list).hasSize(1);
            String logged = appender.list.get(0).getFormattedMessage();
            assertThat(logged)
                    .doesNotContain("supersecret123")
                    .doesNotContain("alice@example.com")
                    .doesNotContain("user@example.com")
                    .doesNotContain("eyJhbGciOiJIUzI1NiJ9")
                    .doesNotContain("key123")
                    .contains("Bearer [REDACTED]")
                    .contains("[REDACTED_EMAIL]")
                    .contains("token=[REDACTED]")
                    .contains("api_key=[REDACTED]");
        } finally {
            logger.detachAppender(appender);
        }
    }

    @Test
    void rejectsBlankMessageAndOversizedFieldsWith400() throws Exception {
        SimpleMeterRegistry registry = new SimpleMeterRegistry();
        OperationalMetricsService metrics = new OperationalMetricsService(registry);
        ClientErrorController controller = new ClientErrorController(metrics);
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler(metrics))
                .build();

        mockMvc.perform(post("/api/client-errors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"route\":\"/\",\"message\":\"   \"}"))
                .andExpect(status().isBadRequest());

        String oversizedStack = "x".repeat(2001);
        mockMvc.perform(post("/api/client-errors")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"route\":\"/\",\"message\":\"Crash\",\"stack\":\"" + oversizedStack + "\"}"))
                .andExpect(status().isBadRequest());

        assertThat(registry.get("FrontendError").counter().count()).isEqualTo(0.0);
    }

    @Test
    void rateLimitFilterEnforces10RequestsPerMinutePerIpOnClientErrors() throws Exception {
        DriverManagerDataSource ds = new DriverManagerDataSource(
                "jdbc:h2:mem:rl_client_err_" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.execute("CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY)");
        for (int i = 0; i < 16; i++) jdbc.update("INSERT INTO shared_rate_locks (id) VALUES (?)", i);
        jdbc.execute("CREATE TABLE shared_rate_buckets (bucket_key VARCHAR(64) PRIMARY KEY, tokens DOUBLE PRECISION NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL)");
        SharedRateLimiter limiter = new SharedRateLimiter(jdbc, new DataSourceTransactionManager(ds));
        RateLimitFilter filter = new RateLimitFilter(limiter);
        AtomicInteger passed = new AtomicInteger();

        for (int i = 0; i < 11; i++) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/client-errors");
            request.setRemoteAddr("198.51.100.99");
            MockHttpServletResponse response = new MockHttpServletResponse();
            FilterChain chain = (req, res) -> {
                passed.incrementAndGet();
                ((MockHttpServletResponse) res).setStatus(204);
            };
            filter.doFilter(request, response, chain);
            if (i < 10) {
                assertThat(response.getStatus()).isEqualTo(204);
            } else {
                assertThat(response.getStatus()).isEqualTo(429);
                assertThat(response.getHeader("Retry-After")).isNotBlank();
            }
        }
        assertThat(passed.get()).isEqualTo(10);
    }
}
