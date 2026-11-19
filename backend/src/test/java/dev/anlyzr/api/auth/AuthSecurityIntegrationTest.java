package dev.anlyzr.api.auth;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.LoginRequest;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class AuthSecurityIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserRepository userRepository;

    @org.junit.jupiter.api.BeforeEach
    void useRequestFactoryThatCanReadUnauthorizedResponses() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    void requiresAnEightCharacterPasswordAndPersistsOnlyABcryptHash() {
        String email = "auth." + System.nanoTime() + "@anlyzr.dev";

        ResponseEntity<String> missing = restTemplate.postForEntity(
                "/api/auth/register", new RegisterRequest("Founder", email, ""), String.class);
        assertThat(missing.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        ResponseEntity<AuthResponse> registered = restTemplate.postForEntity(
                "/api/auth/register", new RegisterRequest("Founder", email, "password123"), AuthResponse.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(userRepository.findByEmail(email)).hasValueSatisfying(user -> {
            assertThat(user.getPassword()).startsWith("$2");
            assertThat(user.getPassword()).isNotEqualTo("password123");
        });
    }

    @Test
    void rejectsIncorrectAndMissingLoginPasswordsWithGenericCredentialsError() {
        String email = "login." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity("/api/auth/register", new RegisterRequest("Founder", email, "password123"), AuthResponse.class);

        ResponseEntity<String> wrongPassword = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest(email, "wrongpass"), String.class);
        ResponseEntity<String> unknownUser = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest("unknown." + System.nanoTime() + "@anlyzr.dev", "wrongpass"), String.class);
        ResponseEntity<String> missingPassword = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest(email, ""), String.class);

        assertThat(wrongPassword.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(unknownUser.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(wrongPassword.getBody()).contains("Invalid credentials");
        assertThat(unknownUser.getBody()).contains("Invalid credentials");
        assertThat(missingPassword.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void refusesUnverifiedOAuthIdentityClaims() {
        String email = "oauth.target." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity("/api/auth/register", new RegisterRequest("Target", email, "password123"), AuthResponse.class);

        ResponseEntity<String> forged = restTemplate.postForEntity(
                "/api/auth/oauth", java.util.Map.of("provider", "google", "email", email), String.class);
        assertThat(forged.getStatusCode()).isEqualTo(HttpStatus.GONE);
        assertThat(forged.getBody()).doesNotContain("refreshToken");
    }

    @Test
    void exposesTheActuatorHealthCheckWithoutAuthentication() {
        ResponseEntity<String> health = restTemplate.getForEntity("/actuator/health", String.class);

        assertThat(health.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(health.getBody()).contains("UP");
    }

    @Test
    void handlesConcurrentDuplicateRegistrationsGracefullyWith409AndNo500s() throws Exception {
        String raceEmail = "race." + System.nanoTime() + "@anlyzr.dev";
        int concurrency = 10;
        java.util.concurrent.ExecutorService executor = java.util.concurrent.Executors.newFixedThreadPool(concurrency);
        java.util.concurrent.CountDownLatch ready = new java.util.concurrent.CountDownLatch(concurrency);
        java.util.concurrent.CountDownLatch start = new java.util.concurrent.CountDownLatch(1);
        java.util.List<java.util.concurrent.Future<Integer>> futures = new java.util.ArrayList<>();

        for (int i = 0; i < concurrency; i++) {
            futures.add(executor.submit(() -> {
                ready.countDown();
                start.await();
                ResponseEntity<String> res = restTemplate.postForEntity(
                        "/api/auth/register",
                        new RegisterRequest("Racer", raceEmail, "password123"),
                        String.class
                );
                return res.getStatusCode().value();
            }));
        }

        ready.await();
        start.countDown();

        java.util.Map<Integer, Integer> counts = new java.util.HashMap<>();
        for (var f : futures) {
            int status = f.get();
            counts.put(status, counts.getOrDefault(status, 0) + 1);
        }
        executor.shutdown();

        assertThat(counts.getOrDefault(500, 0)).isEqualTo(0);
        assertThat(counts.getOrDefault(201, 0)).isEqualTo(1);
        assertThat(counts.getOrDefault(409, 0)).isEqualTo(concurrency - 1);
    }

    @Test
    void logoutIncrementsSessionVersionAndRevokesIssuedJwtImmediately() {
        String email = "logout." + System.nanoTime() + "@anlyzr.dev";
        ResponseEntity<AuthResponse> registered = restTemplate.postForEntity(
                "/api/auth/register", new RegisterRequest("Founder", email, "password123"), AuthResponse.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String token = registered.getBody().token();

        org.springframework.http.HttpHeaders headers = new org.springframework.http.HttpHeaders();
        headers.setBearerAuth(token);
        org.springframework.http.HttpEntity<Void> entity = new org.springframework.http.HttpEntity<>(headers);

        ResponseEntity<String> beforeLogout = restTemplate.exchange(
                "/api/auth/session", org.springframework.http.HttpMethod.GET, entity, String.class);
        assertThat(beforeLogout.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> logoutRes = restTemplate.exchange(
                "/api/auth/logout", org.springframework.http.HttpMethod.POST, entity, String.class);
        assertThat(logoutRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> afterLogout = restTemplate.exchange(
                "/api/auth/session", org.springframework.http.HttpMethod.GET, entity, String.class);
        assertThat(afterLogout.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }
}
