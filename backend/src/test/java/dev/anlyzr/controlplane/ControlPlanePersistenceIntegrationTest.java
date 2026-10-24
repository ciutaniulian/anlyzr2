package dev.anlyzr.controlplane;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class ControlPlanePersistenceIntegrationTest {
    @MockBean private dev.anlyzr.api.subscription.SubscriptionService subscriptionService;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ValidationRunRepository runs;

    @Test void validatesControlPlaneSchemaAndUsesWideUsageCounters() {
        assertThat(runs).isNotNull();
        String type = jdbc.queryForObject("SELECT DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'USAGE_LEDGER' AND COLUMN_NAME = 'TOOL_CALLS'", String.class);
        assertThat(type).isEqualToIgnoringCase("BIGINT");
    }
}
