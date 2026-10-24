package dev.anlyzr;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.sql.DriverManager;

import static org.assertj.core.api.Assertions.assertThat;

class BoardInputMigrationTest {
    @Test void preservesHistoryButStopsLegacyWorkWhoseStartingInputsAreUnknown() throws Exception {
        try (var connection = DriverManager.getConnection("jdbc:h2:mem:board-input-migration;MODE=PostgreSQL");
             var sql = connection.createStatement()) {
            sql.execute("CREATE TABLE users (id VARCHAR PRIMARY KEY)");
            sql.execute("CREATE TABLE validation_runs (id VARCHAR PRIMARY KEY, status VARCHAR, error_code VARCHAR, error_message TEXT, completed_at TIMESTAMP)");
            sql.execute("CREATE TABLE agent_tasks (id VARCHAR PRIMARY KEY, run_id VARCHAR, role VARCHAR, status VARCHAR, lease_until TIMESTAMP, error_code VARCHAR, error_message TEXT, CONSTRAINT uq_agent_task_role UNIQUE(run_id, role))");
            sql.execute("INSERT INTO users VALUES ('owner')");
            sql.execute("INSERT INTO validation_runs(id,status) VALUES ('active','running'),('history','completed')");
            sql.execute("INSERT INTO agent_tasks(id,run_id,role,status) VALUES ('saved','active','investigator','completed'),('pending','active','judge','queued')");
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V49__session_revocation_and_board_inputs.sql"));
            try (var rows = sql.executeQuery("SELECT status,error_code,input_idea FROM validation_runs WHERE id='active'")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("failed");
                assertThat(rows.getString(2)).isEqualTo("input_snapshot_required"); assertThat(rows.getString(3)).isNull();
            }
            try (var rows = sql.executeQuery("SELECT status FROM validation_runs WHERE id='history'")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("completed");
            }
            try (var rows = sql.executeQuery("SELECT status FROM agent_tasks WHERE id='saved'")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("completed");
            }
            try (var rows = sql.executeQuery("SELECT status FROM agent_tasks WHERE id='pending'")) {
                assertThat(rows.next()).isTrue(); assertThat(rows.getString(1)).isEqualTo("failed");
            }
            sql.execute("INSERT INTO agent_tasks(id,run_id,role,status,iteration) VALUES ('next-round','active','investigator','queued',2)");
        }
    }
}
