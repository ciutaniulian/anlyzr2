package dev.anlyzr.customdomain;

import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("dev")
class LegacyDomainProvenanceMigrationTest {
    @Autowired private UserRepository users;
    @Autowired private ProjectService projects;
    @Autowired private CustomDomainRepository domains;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private EntityManager entityManager;

    @Test
    @Transactional
    void migrationResetsAmbiguousVerifiedRowsButPreservesDnsChallenge() throws Exception {
        User owner = new User();
        owner.setName("Domain owner");
        owner.setEmail("domain-migration-" + java.util.UUID.randomUUID() + "@example.test");
        owner.setPassword("unused-test-password");
        owner.setRole("founder");
        owner = users.saveAndFlush(owner);
        String projectId = projects.createProject(owner.getId(),
                new ProjectDraftReq("Domain provenance", "Founders", "b2b_saas")).id();
        CustomDomain domain = new CustomDomain(projectId, null, "migration-" + java.util.UUID.randomUUID() + ".example.test");
        domain.setVerificationToken("preserved-token");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setVerifiedAt(Instant.now());
        domain = domains.saveAndFlush(domain);

        var resource = new ClassPathResource("db/migration/V29__reverify_legacy_custom_domains.sql");
        jdbc.execute(new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8));
        entityManager.clear();

        CustomDomain reset = domains.findById(domain.getId()).orElseThrow();
        assertThat(reset.getVerificationStatus()).isEqualTo("pending");
        assertThat(reset.getVerifiedAt()).isNull();
        assertThat(reset.getVerificationToken()).isEqualTo("preserved-token");
        assertThat(reset.getCnameTarget()).isEqualTo("domains.anlyzr.dev");
    }

    @Test
    @Transactional
    void activationMigrationResetsVerifiedRowsWithoutHttpsProof() throws Exception {
        User owner = new User();
        owner.setName("Domain owner");
        owner.setEmail("domain-activation-" + java.util.UUID.randomUUID() + "@example.test");
        owner.setPassword("unused-test-password");
        owner.setRole("founder");
        owner = users.saveAndFlush(owner);
        String projectId = projects.createProject(owner.getId(),
                new ProjectDraftReq("Domain activation", "Founders", "b2b_saas")).id();
        CustomDomain domain = new CustomDomain(projectId, null, "activation-" + java.util.UUID.randomUUID() + ".example.test");
        domain.setVerificationToken("preserved-token");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setVerifiedAt(Instant.now());
        domain = domains.saveAndFlush(domain);

        var resource = new ClassPathResource("db/migration/V34__custom_domain_activation_evidence.sql");
        String migration = new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
        jdbc.execute(migration.substring(migration.indexOf("UPDATE custom_domains")));
        entityManager.clear();

        CustomDomain reset = domains.findById(domain.getId()).orElseThrow();
        assertThat(reset.getVerificationStatus()).isEqualTo("pending");
        assertThat(reset.getVerifiedAt()).isNull();
        assertThat(reset.getErrorMessage()).contains("HTTPS activation required");
        assertThat(reset.getVerificationToken()).isEqualTo("preserved-token");
    }
}
