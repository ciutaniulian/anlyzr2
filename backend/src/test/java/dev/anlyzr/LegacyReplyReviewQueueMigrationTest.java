package dev.anlyzr;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LegacyReplyReviewQueueMigrationTest {

    @Test
    void inventoriesLegacySourcesWithoutInferringOriginOrChangingRows() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:h2:mem:legacy_reply_review_queue;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")) {
            try (Statement sql = connection.createStatement()) {
                sql.execute("CREATE TABLE sources (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), type VARCHAR(100), status VARCHAR(50), note TEXT, captured_at TIMESTAMP)");
                sql.execute("CREATE TABLE evidence (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), source_id VARCHAR(36), status VARCHAR(50))");
                sql.execute("CREATE TABLE reply_insights (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), evidence_id VARCHAR(36))");

                sql.execute("INSERT INTO sources VALUES ('legacy', 'p', 'outreach_reply', 'verified', 'Reply text', CURRENT_TIMESTAMP)");
                sql.execute("INSERT INTO sources VALUES ('orphan', 'p', 'outreach_reply', 'user_supplied', NULL, CURRENT_TIMESTAMP)");
                sql.execute("INSERT INTO sources VALUES ('manual', 'p', 'outreach_reply', 'user_supplied', 'Owner-reported reply, not independently verified: yes', CURRENT_TIMESTAMP)");
                sql.execute("INSERT INTO sources VALUES ('inbound', 'p', 'outreach_reply', 'verified', 'Authenticated inbound reply: yes', CURRENT_TIMESTAMP)");
                sql.execute("INSERT INTO sources VALUES ('other', 'p', 'analytics_event', 'verified', NULL, CURRENT_TIMESTAMP)");
                sql.execute("INSERT INTO evidence VALUES ('ev1', 'p', 'legacy', 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('ev2', 'p', 'legacy', 'user_supplied')");
                sql.execute("INSERT INTO evidence VALUES ('foreign', 'other_project', 'legacy', 'verified')");
                sql.execute("INSERT INTO reply_insights VALUES ('ri1', 'p', 'ev1')");
                sql.execute("INSERT INTO reply_insights VALUES ('ri2', 'p', 'ev1')");
                sql.execute("INSERT INTO reply_insights VALUES ('ri3', 'other_project', 'ev1')");
            }

            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V32__legacy_reply_review_queue.sql"));

            try (Statement sql = connection.createStatement(); ResultSet rows = sql.executeQuery(
                    "SELECT source_id, origin_certainty, linked_evidence_count, trusted_evidence_count, insight_reference_count " +
                    "FROM legacy_reply_review_queue ORDER BY source_id")) {
                assertTrue(rows.next());
                assertEquals("legacy", rows.getString(1));
                assertEquals("unknown_manual_or_inbound", rows.getString(2));
                assertEquals(2, rows.getInt(3));
                assertEquals(1, rows.getInt(4));
                assertEquals(2, rows.getInt(5));
                assertTrue(rows.next());
                assertEquals("orphan", rows.getString(1));
                assertEquals(0, rows.getInt(3));
                assertFalse(rows.next());
            }
            try (Statement sql = connection.createStatement(); ResultSet row = sql.executeQuery("SELECT status FROM sources WHERE id = 'legacy'")) {
                assertTrue(row.next());
                assertEquals("verified", row.getString(1));
            }
        }
    }
}
