package dev.anlyzr;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LegacyPublicCtaMigrationTest {

    @Test
    void downgradesOnlyLegacyPublicCtaTriples() throws Exception {
        try (Connection connection = DriverManager.getConnection("jdbc:h2:mem:legacy_cta_migration;MODE=PostgreSQL;DB_CLOSE_DELAY=-1")) {
            try (Statement sql = connection.createStatement()) {
                sql.execute("CREATE TABLE sources (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), title VARCHAR(500), type VARCHAR(100), publisher VARCHAR(500), url VARCHAR(2000), status VARCHAR(50), note TEXT)");
                sql.execute("CREATE TABLE claims (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), text TEXT, assumption_type VARCHAR(100), confidence INTEGER, status VARCHAR(50))");
                sql.execute("CREATE TABLE evidence (id VARCHAR(36) PRIMARY KEY, project_id VARCHAR(36), source_id VARCHAR(36), claim_id VARCHAR(36), summary TEXT, dimension VARCHAR(100), status VARCHAR(50), evidence_kind VARCHAR(50), strength VARCHAR(20))");

                sql.execute("INSERT INTO sources VALUES ('slug', 'p', 'Landing Page Conversion: Test', 'analytics_event', 'Public Landing Page (/v/test)', '/v/test', 'verified', NULL)");
                sql.execute("INSERT INTO claims VALUES ('slug', 'p', 'Organic/referral visitor converted on Test (signup)', 'demand', 85, 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('slug', 'p', 'slug', 'slug', 'Visitor completed ''Join'' on the published landing page.', 'demand', 'verified', 'observed_behavior', 'medium')");

                // A reused custom-domain source may already have been downgraded by a newer submission.
                sql.execute("INSERT INTO sources VALUES ('domain', 'p', 'Custom Domain Conversion: Test', 'analytics_event', 'Custom Domain (test.example)', 'https://test.example', 'user_supplied', NULL)");
                sql.execute("INSERT INTO claims VALUES ('domain', 'p', 'Verified custom domain visitor converted on test.example (signup)', 'demand', 85, 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('domain', 'p', 'domain', 'domain', 'High-intent waitlist signup by a@example.com on custom domain test.example for ''Join''', 'demand', 'verified', 'manual_observation', 'medium')");

                sql.execute("INSERT INTO sources VALUES ('other', 'p', 'Landing Page Conversion: Test', 'analytics_event', 'Public Landing Page (/v/test)', '/v/test', 'verified', NULL)");
                sql.execute("INSERT INTO claims VALUES ('other', 'p', 'Independent interview supported demand', 'demand', 85, 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('other', 'p', 'other', 'other', 'Visitor completed an interview', 'demand', 'verified', 'observed_behavior', 'medium')");

                sql.execute("INSERT INTO sources VALUES ('oldreply', 'p2', 'Outreach Reply: positive', 'outreach_reply', 'Campaign', NULL, 'verified', 'Let''s talk')");
                sql.execute("INSERT INTO claims VALUES ('oldreply', 'p2', 'Customer quote: Let''s talk', 'demand', 75, 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('oldreply', 'p2', 'oldreply', 'oldreply', 'Quote: Let''s talk', 'demand', 'verified', 'customer_statement', 'medium')");

                sql.execute("INSERT INTO sources VALUES ('newreply', 'p3', 'Outreach Reply: positive', 'outreach_reply', 'Campaign', NULL, 'verified', 'Authenticated inbound reply: Let''s talk')");
                sql.execute("INSERT INTO claims VALUES ('newreply', 'p3', 'Customer quote: Let''s talk', 'demand', 75, 'verified')");
                sql.execute("INSERT INTO evidence VALUES ('newreply', 'p3', 'newreply', 'newreply', 'Quote: Let''s talk', 'demand', 'verified', 'customer_statement', 'medium')");
            }

            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V20__downgrade_legacy_public_cta_evidence.sql"));
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V22__legacy_evidence_audit_view.sql"));

            assertRow(connection, "evidence", "slug", "user_supplied");
            assertRow(connection, "claims", "slug", "user_supplied");
            assertRow(connection, "sources", "slug", "user_supplied");
            assertRow(connection, "evidence", "domain", "user_supplied");
            assertRow(connection, "claims", "domain", "user_supplied");
            assertRow(connection, "evidence", "other", "verified");
            assertRow(connection, "claims", "other", "verified");
            assertRow(connection, "sources", "other", "verified");
            try (Statement sql = connection.createStatement(); ResultSet result = sql.executeQuery("SELECT evidence_kind, strength FROM evidence WHERE id='slug'")) {
                result.next();
                assertEquals("assumption", result.getString(1));
                assertEquals("weak", result.getString(2));
            }
            try (Statement sql = connection.createStatement(); ResultSet result = sql.executeQuery("SELECT confidence FROM claims WHERE id='domain'")) {
                result.next();
                assertEquals(0, result.getInt(1));
            }
            try (Statement sql = connection.createStatement(); ResultSet result = sql.executeQuery(
                    "SELECT project_id, finding_type, origin_certainty FROM legacy_evidence_audit ORDER BY evidence_id")) {
                result.next();
                assertEquals("p", result.getString(1));
                assertEquals("legacy_public_cta", result.getString(2));
                assertEquals("identified", result.getString(3));
                result.next();
                assertEquals("p2", result.getString(1));
                assertEquals("legacy_outreach_reply", result.getString(2));
                assertEquals("unknown_manual_or_inbound", result.getString(3));
                result.next();
                assertEquals("p", result.getString(1));
                assertEquals("legacy_public_cta", result.getString(2));
                assertEquals(false, result.next());
            }
        }
    }

    private void assertRow(Connection connection, String table, String id, String expectedStatus) throws Exception {
        try (Statement sql = connection.createStatement(); ResultSet result = sql.executeQuery("SELECT status FROM " + table + " WHERE id='" + id + "'")) {
            result.next();
            assertEquals(expectedStatus, result.getString(1), table + "/" + id);
        }
    }
}
