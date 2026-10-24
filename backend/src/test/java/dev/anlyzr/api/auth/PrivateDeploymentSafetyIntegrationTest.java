package dev.anlyzr.api.auth;

import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Runs the actual hosted profile; only persistence and the disabled worker are test overrides. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:private-deployment;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
        "spring.datasource.driver-class-name=org.h2.Driver", "spring.datasource.username=sa",
        "spring.datasource.password=", "spring.jpa.database-platform=org.hibernate.dialect.H2Dialect",
        "anlyzr.jwt.secret=private-deployment-test-secret-that-is-at-least-sixty-four-characters-long",
        "anlyzr.board.worker.enabled=false"
})
@ActiveProfiles("aws-test")
class PrivateDeploymentSafetyIntegrationTest {
    @Autowired TestRestTemplate http;
    @Autowired UserRepository users;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired JwtUtil jwt;

    @Test
    void privateProfileClosesRegistrationRecoveryAndUnsignedBillingBeforeAnyMutation() {
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        var capabilities = http.getForEntity("/api/capabilities", DeploymentCapabilitiesController.Capabilities.class);
        assertThat(capabilities.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(capabilities.getBody()).isEqualTo(
                new DeploymentCapabilitiesController.Capabilities(false, false, false));

        String email = "private-" + System.nanoTime() + "@example.test";
        assertThat(http.postForEntity("/api/auth/register",
                new AuthController.RegisterRequest("Tester", email, "password123"), String.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(users.findByEmail(email)).isEmpty();
        assertThat(http.postForEntity("/api/auth/forgot-password",
                new AuthController.ForgotPasswordRequest(email), String.class).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(http.postForEntity("/api/auth/reset-password",
                new AuthController.ResetPasswordRequest("unused-reset-token", "password123"), String.class).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);

        User user = new User();
        user.setName("Private tester"); user.setEmail(email);
        user.setPassword("$2a$10$test.only.hash.not.used.for.password.authentication");
        user = users.saveAndFlush(user);
        Subscription subscription = new Subscription();
        subscription.setUserId(user.getId()); subscription.setTier("free");
        subscription.setCreditsTotal(25); subscription.setCreditsRemaining(7);
        subscriptions.saveAndFlush(subscription);

        Map<String, Object> forgedEvent = Map.of("id", "forged-" + System.nanoTime(),
                "type", "checkout.session.completed", "data", Map.of("object", Map.of(
                        "client_reference_id", user.getId(), "metadata", Map.of("tier", "team"))));
        assertThat(http.postForEntity("/api/subscription/webhook", forgedEvent, String.class).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(subscriptions.findByUserId(user.getId())).hasValueSatisfying(value -> {
            assertThat(value.getTier()).isEqualTo("free");
            assertThat(value.getCreditsRemaining()).isEqualTo(7);
        });

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(jwt.generateToken(user.getId(), user.getEmail()));
        headers.setContentType(MediaType.APPLICATION_JSON);
        assertThat(http.exchange("/api/subscription/checkout", HttpMethod.POST,
                new HttpEntity<>(Map.of("tier", "team", "interval", "monthly"), headers), String.class).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(http.exchange("/api/subscription/portal", HttpMethod.POST,
                new HttpEntity<>("{}", headers), String.class).getStatusCode())
                .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }
}
