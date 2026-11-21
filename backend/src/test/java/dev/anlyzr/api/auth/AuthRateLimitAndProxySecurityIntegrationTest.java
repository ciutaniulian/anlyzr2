package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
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
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.ApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.filter.ForwardedHeaderFilter;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:auth-ratelimit-proxy;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL"
})
@TestPropertySource(properties = {
        "anlyzr.auth.rate-limit.max-requests=3",
        "anlyzr.public.rate-limit.max-requests=5",
        "anlyzr.auth.rate-limit.per-account-login-max-requests=2",
        "anlyzr.auth.rate-limit.per-account-forgot-password-max-requests=2"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class AuthRateLimitAndProxySecurityIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired ApplicationContext context;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired LandingPageRepository landingPages;
    @Autowired CustomDomainRepository customDomains;
    @Autowired PasswordEncoder passwordEncoder;
    @MockBean EmailService emailService;

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void forwardedHeaderFilterIsDisabledAndSpoofedForwardedHeadersCannotBypassRateLimitOrHostRouting() throws Exception {
        assertThat(context.getBeansOfType(ForwardedHeaderFilter.class)).isEmpty();

        User owner = createUser("proxy-owner-" + UUID.randomUUID() + "@anlyzr.test", "CorrectPassword123!");
        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Proxy Guard Project");
        project.setOriginalIdea("Testing custom domain host isolation");
        project.setTargetCustomer("Security Engineers");
        project = projects.saveAndFlush(project);

        LandingPage page = new LandingPage();
        page.setProjectId(project.getId());
        page.setSlug("proxy-guard-" + UUID.randomUUID().toString().substring(0, 8));
        page.setHypothesis("Valid demand");
        page.setAudience("Engineers");
        page.setHeadline("Verified Domain Headline");
        page.setState("published");
        page = landingPages.saveAndFlush(page);

        String verifiedHost = "verified-" + UUID.randomUUID().toString().substring(0, 8) + ".brand.test";
        CustomDomain domain = new CustomDomain(project.getId(), page.getId(), verifiedHost);
        domain.setCnameTarget("domains.anlyzr.dev");
        domain.setVerificationStatus("verified");
        domain.setVerifiedAt(Instant.now());
        domain.setActivationCertificateArn("arn:aws:acm:eu-central-1:123456789012:certificate/test");
        domain.setActivationListenerRuleArn("arn:aws:elasticloadbalancing:eu-central-1:123456789012:listener-rule/test");
        domain.setActivationHttpsVerifiedAt(Instant.now());
        customDomains.saveAndFlush(domain);

        // 1. Spoofing X-Forwarded-Host / Forwarded: host=... with Host: localhost must NOT route to verifiedHost
        mvc.perform(get("/")
                        .header("Host", "localhost")
                        .header("X-Forwarded-Host", verifiedHost)
                        .header("Forwarded", "host=" + verifiedHost))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", "localhost")
                        .header("X-Forwarded-Host", verifiedHost)
                        .header("Forwarded", "host=" + verifiedHost))
                .andExpect(status().isNotFound());

        // 2. Multiple distinct Host headers fail closed with 404 unlinked JSON
        mvc.perform(get("/api/public/custom-domain/resolve")
                        .header("Host", "localhost")
                        .header("Host", verifiedHost))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value("unlinked"));

        // 3. Bracketed IPv6 loopback host is recognized as system host (passes HostDomainRoutingFilter)
        mvc.perform(get("/api/public/v/" + page.getSlug())
                        .header("Host", "[::1]:8080"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.headline").value("Verified Domain Headline"));

        // 4. Spoofing X-Forwarded-For and Forwarded: for=... from an untrusted peer cannot bypass auth IP limit (3)
        String attackerPeer = "198.51.100.10";
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/api/auth/login")
                            .with(req -> { req.setRemoteAddr(attackerPeer); return req; })
                            .header("X-Forwarded-For", "203.0.113." + (i + 1))
                            .header("Forwarded", "for=203.0.113." + (i + 1))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of(
                                    "email", "missing-" + i + "@anlyzr.test",
                                    "password", "WrongPassword123!"))))
                    .andExpect(status().isUnauthorized());
        }

        mvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr(attackerPeer); return req; })
                        .header("X-Forwarded-For", "203.0.113.99")
                        .header("Forwarded", "for=203.0.113.99")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "email", "missing-4@anlyzr.test",
                                "password", "WrongPassword123!"))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));

        // 5. Public page general bucket (5) for the same IP remains independent of the exhausted auth bucket
        mvc.perform(get("/api/public/v/" + page.getSlug())
                        .with(req -> { req.setRemoteAddr(attackerPeer); return req; }))
                .andExpect(status().isOk());
    }

    @Test
    void perAccountLoginAndForgotPasswordRateLimitsEnforce429WithRetryAfterAcrossDistinctIps() throws Exception {
        String victimEmail = "victim-" + UUID.randomUUID() + "@anlyzr.test";
        String otherEmail = "other-" + UUID.randomUUID() + "@anlyzr.test";
        createUser(victimEmail, "CorrectPassword123!");
        createUser(otherEmail, "CorrectPassword123!");

        // Login limit per account = 2 across distinct IPs
        for (int i = 0; i < 2; i++) {
            String ip = "198.51.100." + (20 + i);
            mvc.perform(post("/api/auth/login")
                            .with(req -> { req.setRemoteAddr(ip); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of(
                                    "email", victimEmail,
                                    "password", "WrongPassword123!"))))
                    .andExpect(status().isUnauthorized());
        }

        mvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("198.51.100.29"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "email", victimEmail,
                                "password", "CorrectPassword123!"))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));

        // Unrelated account can still log in
        mvc.perform(post("/api/auth/login")
                        .with(req -> { req.setRemoteAddr("198.51.100.30"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "email", otherEmail,
                                "password", "CorrectPassword123!"))))
                .andExpect(status().isOk());

        // Forgot-password limit per account = 2 across distinct IPs
        for (int i = 0; i < 2; i++) {
            String ip = "198.51.100." + (40 + i);
            mvc.perform(post("/api/auth/forgot-password")
                            .with(req -> { req.setRemoteAddr(ip); return req; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("email", victimEmail))))
                    .andExpect(status().isOk());
        }

        mvc.perform(post("/api/auth/forgot-password")
                        .with(req -> { req.setRemoteAddr("198.51.100.49"); return req; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", victimEmail))))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    private User createUser(String email, String rawPassword) {
        User u = new User();
        u.setEmail(email);
        u.setName("Rate Limit Test User");
        u.setRole("founder");
        u.setPassword(passwordEncoder.encode(rawPassword));
        return users.saveAndFlush(u);
    }
}
