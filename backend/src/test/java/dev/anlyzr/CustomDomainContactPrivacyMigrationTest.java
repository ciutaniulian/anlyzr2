package dev.anlyzr;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

import static org.assertj.core.api.Assertions.assertThat;

class CustomDomainContactPrivacyMigrationTest {
    @Test
    void scrubsOnlyGeneratedContactTemplatesAndRevokesTheirFrozenSnapshots() throws Exception {
        String postgresUrl = System.getenv("ANLYZR_TEST_PRIVACY_MIGRATION_URL");
        try (Connection connection = postgresUrl == null
                ? DriverManager.getConnection("jdbc:h2:mem:domain_contact_privacy;MODE=PostgreSQL")
                : DriverManager.getConnection(postgresUrl, System.getenv("ANLYZR_TEST_POSTGRES_USER"), System.getenv("ANLYZR_TEST_POSTGRES_PASSWORD"))) {
            try (Statement sql = connection.createStatement()) {
                sql.execute("CREATE TABLE sources (id VARCHAR PRIMARY KEY, project_id VARCHAR, type VARCHAR, publisher VARCHAR, url VARCHAR, note TEXT)");
                sql.execute("CREATE TABLE claims (id VARCHAR PRIMARY KEY, project_id VARCHAR, assumption_type VARCHAR, text TEXT)");
                sql.execute("CREATE TABLE evidence (id VARCHAR PRIMARY KEY, project_id VARCHAR, source_id VARCHAR, claim_id VARCHAR, dimension VARCHAR, summary TEXT)");
                sql.execute("CREATE TABLE landing_pages (id VARCHAR PRIMARY KEY, project_id VARCHAR)");
                sql.execute("CREATE TABLE public_cta_submissions (id VARCHAR PRIMARY KEY, page_id VARCHAR, email VARCHAR, custom_domain VARCHAR, action VARCHAR)");
                sql.execute("CREATE TABLE timeline_events (id VARCHAR PRIMARY KEY, project_id VARCHAR, label VARCHAR, type VARCHAR, detail TEXT)");
                sql.execute("CREATE TABLE report_shares (id VARCHAR PRIMARY KEY, snapshot_json TEXT, revoked_at TIMESTAMP WITH TIME ZONE)");
                sql.execute("INSERT INTO landing_pages VALUES ('page', 'project')");
                sql.execute("INSERT INTO public_cta_submissions VALUES ('contact', 'page', 'private@example.test', 'waitlist.example.test', 'signup')");
                sql.execute("INSERT INTO sources VALUES ('generated-source', 'project', 'analytics_event', 'Custom Domain (waitlist.example.test)', 'https://waitlist.example.test', 'Unverified public form submission via ''signup'' by private@example.test on custom domain waitlist.example.test')");
                sql.execute("INSERT INTO claims VALUES ('generated-claim', 'project', 'demand', 'Unverified visitor submitted a public form on waitlist.example.test (signup)')");
                sql.execute("INSERT INTO evidence VALUES ('generated-evidence', 'project', 'generated-source', 'generated-claim', 'demand', 'Unverified public form submission by private@example.test on custom domain waitlist.example.test for ''Join waitlist''')");
                sql.execute("INSERT INTO claims VALUES ('legacy-claim', 'project', 'demand', 'Verified custom domain visitor converted on waitlist.example.test (signup)')");
                sql.execute("INSERT INTO evidence VALUES ('legacy-evidence', 'project', 'generated-source', 'legacy-claim', 'demand', 'High-intent waitlist signup by private@example.test on custom domain waitlist.example.test for ''Join waitlist''')");
                // Sharing an analytics source alone does not make owner-written evidence generated.
                sql.execute("INSERT INTO claims VALUES ('manual-claim', 'project', 'demand', 'Independent interview notes')");
                sql.execute("INSERT INTO evidence VALUES ('manual-evidence', 'project', 'generated-source', 'manual-claim', 'demand', 'Unverified public form submission by private@example.test on custom domain waitlist.example.test for ''owner text''')");
                sql.execute("INSERT INTO timeline_events VALUES ('generated-event', 'project', 'Custom domain conversion', 'experiment', 'Visitor converted on waitlist.example.test (private@example.test)')");
                sql.execute("INSERT INTO timeline_events VALUES ('manual-event', 'project', 'Owner notes', 'experiment', 'Visitor converted on waitlist.example.test (private@example.test)')");
                sql.execute("INSERT INTO report_shares VALUES ('affected', '{\"evidence\":[{\"id\":\"generated-evidence\",\"summary\":\"private@example.test\"}]}', NULL)");
                sql.execute("INSERT INTO report_shares VALUES ('legacy', '{\"evidence\":[{\"id\":\"legacy-evidence\"}]}', NULL)");
                sql.execute("INSERT INTO report_shares VALUES ('unrelated', '{\"evidence\":[{\"id\":\"manual-evidence\"}]}', NULL)");
                sql.execute("INSERT INTO report_shares VALUES ('already-revoked', '{\"evidence\":[{\"id\":\"generated-evidence\"}]}', TIMESTAMP WITH TIME ZONE '2026-01-01 00:00:00+00')");
            }
            String originalSnapshot = value(connection, "SELECT snapshot_json FROM report_shares WHERE id='affected'");
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/migration/V42__custom_domain_contact_privacy.sql"));
            assertThat(value(connection, "SELECT summary FROM evidence WHERE id='generated-evidence'")).doesNotContain("private@example.test");
            assertThat(value(connection, "SELECT summary FROM evidence WHERE id='legacy-evidence'")).doesNotContain("private@example.test");
            assertThat(value(connection, "SELECT note FROM sources WHERE id='generated-source'")).doesNotContain("private@example.test");
            assertThat(value(connection, "SELECT detail FROM timeline_events WHERE id='generated-event'")).doesNotContain("private@example.test");
            assertThat(value(connection, "SELECT summary FROM evidence WHERE id='manual-evidence'")).contains("private@example.test", "owner text");
            assertThat(value(connection, "SELECT detail FROM timeline_events WHERE id='manual-event'")).contains("private@example.test");
            assertThat(value(connection, "SELECT email FROM public_cta_submissions WHERE id='contact'")).isEqualTo("private@example.test");
            assertThat(value(connection, "SELECT revoked_at FROM report_shares WHERE id='affected'")).isNotNull();
            assertThat(value(connection, "SELECT revoked_at FROM report_shares WHERE id='legacy'")).isNotNull();
            assertThat(value(connection, "SELECT revoked_at FROM report_shares WHERE id='unrelated'")).isNull();
            assertThat(value(connection, "SELECT revoked_at FROM report_shares WHERE id='already-revoked'")).startsWith("2026-01-01");
            assertThat(value(connection, "SELECT snapshot_json FROM report_shares WHERE id='affected'")).isEqualTo(originalSnapshot);
        }
    }

    private String value(Connection connection, String query) throws Exception {
        try (Statement sql = connection.createStatement(); var result = sql.executeQuery(query)) {
            result.next();
            return result.getString(1);
        }
    }
}

