package dev.analyzr.api.auth;

import dev.analyzr.api.auth.AuthController.AuthResponse;
import dev.analyzr.api.auth.AuthController.LoginRequest;
import dev.analyzr.api.auth.AuthController.RegisterRequest;
import dev.analyzr.domain.user.UserRepository;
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
        String email = "auth." + System.nanoTime() + "@analyzr.dev";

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
        String email = "login." + System.nanoTime() + "@analyzr.dev";
        restTemplate.postForEntity("/api/auth/register", new RegisterRequest("Founder", email, "password123"), AuthResponse.class);

        ResponseEntity<String> wrongPassword = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest(email, "wrongpass"), String.class);
        ResponseEntity<String> unknownUser = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest("unknown." + System.nanoTime() + "@analyzr.dev", "wrongpass"), String.class);
        ResponseEntity<String> missingPassword = restTemplate.postForEntity(
                "/api/auth/login", new LoginRequest(email, ""), String.class);

        assertThat(wrongPassword.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(unknownUser.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(wrongPassword.getBody()).contains("Invalid credentials");
        assertThat(unknownUser.getBody()).contains("Invalid credentials");
        assertThat(missingPassword.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void exposesTheActuatorHealthCheckWithoutAuthentication() {
        ResponseEntity<String> health = restTemplate.getForEntity("/actuator/health", String.class);

        assertThat(health.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(health.getBody()).contains("UP");
    }
}
