package dev.anlyzr.customdomain;

import dev.anlyzr.api.customdomain.CustomDomainService;
import dev.anlyzr.api.customdomain.DnsVerificationService;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.ClaimRepository;
import dev.anlyzr.domain.evidence.EvidenceRepository;
import dev.anlyzr.domain.evidence.SourceRepository;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import dev.anlyzr.api.customdomain.HostDomainRoutingFilter;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

class CustomDomainSimulationGuardTest {
    private final CustomDomainRepository domains = mock(CustomDomainRepository.class);
    private final ProjectRepository projects = mock(ProjectRepository.class);

    @Test
    void productionCannotSimulateDnsVerification() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        assertBlocked(environment);
    }

    @Test
    void mixedDevAndProductionProfilesCannotSimulateDnsVerification() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev", "prod");
        assertBlocked(environment);
    }

    @Test
    void missingExplicitDevelopmentProfileCannotSimulateDnsVerification() {
        assertBlocked(new MockEnvironment());
    }

    @Test
    void productionDoesNotRouteAStoredSimulatedDomain() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        assertThat(serviceFor(environment).findRoutableDomain("demo.example")).isEmpty();
        verify(domains).findByDomainAndVerificationStatus("demo.example", "verified");
        org.mockito.Mockito.verify(domains, org.mockito.Mockito.never())
                .findByDomainAndVerificationStatus("demo.example", "simulated");
    }

    @Test
    void developmentRoutesAStoredSimulatedDomain() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");
        CustomDomain simulated = new CustomDomain("project", null, "demo.example");
        simulated.setCnameTarget("domains.anlyzr.dev");
        simulated.setVerificationStatus("simulated");
        when(domains.findByDomainAndVerificationStatus("demo.example", "simulated"))
                .thenReturn(Optional.of(simulated));
        assertThat(serviceFor(environment)
                .findRoutableDomain("demo.example")).contains(simulated);
    }

    @Test
    void dnsOnlyAndUnprovenVerifiedRowsNeverRoute() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        CustomDomain domain = new CustomDomain("project", null, "demo.example");
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("pending_activation");
        when(domains.findByDomainAndVerificationStatus("demo.example", "verified"))
                .thenReturn(Optional.empty());
        assertThat(serviceFor(environment).findRoutableDomain("demo.example")).isEmpty();

        domain.setVerificationStatus("verified");
        when(domains.findByDomainAndVerificationStatus("demo.example", "verified"))
                .thenReturn(Optional.of(domain));
        assertThat(serviceFor(environment).findRoutableDomain("demo.example")).isEmpty();
        domain.setActivationCertificateArn("arn:aws:acm:region:account:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:region:account:listener-rule/test");
        assertThat(serviceFor(environment).findRoutableDomain("demo.example")).isEmpty();
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        assertThat(serviceFor(environment).findRoutableDomain("demo.example")).contains(domain);
    }

    @Test
    void configuredAppHostAndAlbHealthRequestBypassCustomDomainLookup() throws Exception {
        MockEnvironment environment = new MockEnvironment();
        environment.setProperty("APP_BASE_URL", "https://frontend.prod.anlyzr.example.com");
        CustomDomainService service = serviceFor(environment);
        assertThat(service.isSystemHost("frontend.prod.anlyzr.example.com")).isTrue();
        assertThat(service.isSystemHost("customer.example.org")).isFalse();

        HostDomainRoutingFilter filter = new HostDomainRoutingFilter(service);
        MockHttpServletRequest health = new MockHttpServletRequest("GET", "/actuator/health");
        health.addHeader("Host", "10.0.1.27:8080");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(health, response, chain);
        assertThat(chain.getRequest()).isSameAs(health);
        verifyNoInteractions(domains);
    }

    @Test
    void liveDomainCannotBeDisconnectedBeforeOperatorRemovesHttpsRoute() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        CustomDomain domain = new CustomDomain("project", null, "customer.example.org");
        domain.setVerificationStatus("verified");
        domain.setActivationCertificateArn("arn:aws:acm:region:account:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:region:account:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(java.time.Instant.now());
        when(projects.findByIdAndUserId("project", "user")).thenReturn(Optional.of(new Project()));
        when(domains.findByIdAndProjectId("domain", "project")).thenReturn(Optional.of(domain));

        assertThatThrownBy(() -> serviceFor(environment).deleteDomain("user", "project", "domain"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        org.mockito.Mockito.verify(domains, never()).delete(domain);
    }

    @Test
    void provisioningDomainCannotBeDeletedOrReverifiedByItsOwner() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        CustomDomain domain = new CustomDomain("project", null, "customer.example.org");
        domain.setVerificationStatus("provisioning");
        when(projects.findByIdAndUserId("project", "user")).thenReturn(Optional.of(new Project()));
        when(domains.findByIdAndProjectId("domain", "project")).thenReturn(Optional.of(domain));
        CustomDomainService service = serviceFor(environment);

        assertThatThrownBy(() -> service.deleteDomain("user", "project", "domain"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        assertThatThrownBy(() -> service.verifyDomain("user", "project", "domain"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.CONFLICT));
        org.mockito.Mockito.verify(domains, never()).delete(domain);
    }

    private void assertBlocked(MockEnvironment environment) {
        CustomDomainService service = serviceFor(environment);

        assertThatThrownBy(() -> service.simulateVerifyDomain("user", "project", "domain"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> org.assertj.core.api.Assertions.assertThat(error.getStatusCode())
                                .isEqualTo(HttpStatus.NOT_FOUND));
        verifyNoInteractions(domains, projects);
    }

    private CustomDomainService serviceFor(MockEnvironment environment) {
        return new CustomDomainService(
                domains, projects,
                mock(LandingPageRepository.class), mock(PublicCtaSubmissionRepository.class),
                mock(SourceRepository.class), mock(ClaimRepository.class), mock(EvidenceRepository.class),
                mock(ProjectService.class), mock(DnsVerificationService.class), environment);
    }
}
