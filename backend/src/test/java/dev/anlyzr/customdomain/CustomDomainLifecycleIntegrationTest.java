package dev.anlyzr.customdomain;

import dev.anlyzr.api.customdomain.CustomDomainService;
import dev.anlyzr.api.customdomain.CustomDomainDtos.CreateCustomDomainRequest;
import dev.anlyzr.api.customdomain.DnsVerificationService;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.sql.Timestamp;
import java.util.UUID;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Operator certificate evidence is a local fixture, not an external HTTPS verification. */
@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:domain-lifecycle;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"})
@ActiveProfiles("dev")
@AutoConfigureMockMvc
@Import(CustomDomainLifecycleIntegrationTest.LocalDns.class)
class CustomDomainLifecycleIntegrationTest {
    @Autowired CustomDomainService service;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired LandingPageRepository pages;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    @Test void dnsProofRequiresSeparateActivationAndDeactivationBeforeDisconnect() throws Exception {
        User owner = new User(); owner.setName("Domain owner"); owner.setEmail(UUID.randomUUID() + "@example.test"); owner.setPassword("unused"); owner.setRole("founder"); owner = users.saveAndFlush(owner);
        Project project = new Project(); project.setUserId(owner.getId()); project.setName("Lifecycle project"); project.setOriginalIdea("Test"); project.setTargetCustomer("Teams"); project = projects.saveAndFlush(project);
        LandingPage page = new LandingPage(); page.setProjectId(project.getId()); page.setHypothesis("Test"); page.setAudience("Teams"); page.setHeadline("Lifecycle landing"); page.setSlug(UUID.randomUUID().toString()); page.setState("published"); page = pages.saveAndFlush(page);
        String host = "lifecycle-" + UUID.randomUUID() + ".customer.test";
        var domain = service.createDomain(owner.getId(), project.getId(), new CreateCustomDomainRequest(host, page.getId()));
        assertThat(domain.verificationStatus()).isEqualTo("pending");
        assertThat(service.verifyDomain(owner.getId(), project.getId(), domain.id()).verificationStatus()).isEqualTo("pending_activation");
        assertThat(service.findRoutableDomain(host)).isEmpty();
        mvc.perform(get("/api/public/custom-domain/resolve").header("Host", host)).andExpect(status().isNotFound());
        jdbc.update("UPDATE custom_domains SET verification_status = 'verified' WHERE id = ?", domain.id());
        assertThat(service.findRoutableDomain(host)).isEmpty();
        jdbc.update("UPDATE custom_domains SET verification_status = 'verified', activation_certificate_arn = ?, activation_listener_rule_arn = ?, activation_https_verified_at = ? WHERE id = ?",
                "arn:aws:acm:eu-central-1:123456789012:certificate/local-test", "arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/local-test", Timestamp.from(Instant.now()), domain.id());
        assertThat(service.findRoutableDomain(host)).isPresent();
        mvc.perform(get("/api/public/custom-domain/resolve").header("Host", host)).andExpect(status().isOk())
                .andExpect(jsonPath("$.projectName").value("Lifecycle project")).andExpect(jsonPath("$.page.id").value(page.getId()));
        assertThat(service.verifyDomain(owner.getId(), project.getId(), domain.id()).verificationStatus()).isEqualTo("verified");
        String ownerId = owner.getId(), projectId = project.getId(), domainId = domain.id();
        assertThatThrownBy(() -> service.deleteDomain(ownerId, projectId, domainId)).isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode().value()).isEqualTo(409));
        jdbc.update("UPDATE custom_domains SET verification_status = 'provisioning' WHERE id = ?", domain.id());
        assertThat(service.findRoutableDomain(host)).isEmpty();
        mvc.perform(get("/api/public/custom-domain/resolve").header("Host", host)).andExpect(status().isNotFound());
        assertThatThrownBy(() -> service.verifyDomain(ownerId, projectId, domainId)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.deleteDomain(ownerId, projectId, domainId)).isInstanceOf(ResponseStatusException.class);
        jdbc.update("UPDATE custom_domains SET verification_status = 'pending_activation', activation_certificate_arn = NULL, activation_listener_rule_arn = NULL, activation_https_verified_at = NULL WHERE id = ?", domain.id());
        service.deleteDomain(ownerId, projectId, domainId);
        assertThat(service.listDomains(ownerId, projectId)).isEmpty();
    }

    @TestConfiguration
    static class LocalDns {
        @Bean @Primary DnsVerificationService controlledDns() {
            return new DnsVerificationService("frontend.local.test", "") {
                @Override protected String lookupCname(String host) { return "FRONTEND.LOCAL.TEST."; }
            };
        }
    }
}
