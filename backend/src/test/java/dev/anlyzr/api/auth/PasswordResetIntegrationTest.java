package dev.anlyzr.api.auth;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.ForgotPasswordRequest;
import dev.anlyzr.api.auth.AuthController.LoginRequest;
import dev.anlyzr.api.auth.AuthController.MessageResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.api.auth.AuthController.ResetPasswordRequest;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;

import java.util.Optional;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class PasswordResetIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordResetTokenService passwordResetTokenService;

    @Autowired
    private PasswordResetTokenRepository tokenRepository;

    @BeforeEach
    void setupClient() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    void forgotPassword_forExistingUser_generatesTokenAndReturnsSuccess() {
        String email = "reset.user." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Reset Candidate", email, "initialPassword123"),
                AuthResponse.class
        );

        ResponseEntity<MessageResponse> response = restTemplate.postForEntity(
                "/api/auth/forgot-password",
                new ForgotPasswordRequest(email),
                MessageResponse.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
        assertThat(response.getBody().message()).contains("If that email address is registered");
    }

    @Test
    void forgotPassword_forUnknownUser_returnsIdenticalSuccessToPreventEnumeration() {
        String unknownEmail = "nonexistent." + System.nanoTime() + "@anlyzr.dev";

        ResponseEntity<MessageResponse> response = restTemplate.postForEntity(
                "/api/auth/forgot-password",
                new ForgotPasswordRequest(unknownEmail),
                MessageResponse.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().success()).isTrue();
        assertThat(response.getBody().message()).contains("If that email address is registered");
    }

    @Test
    void resetPassword_withValidToken_updatesPasswordAndEnablesNewLogin() {
        String email = "reset.flow." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Flow Candidate", email, "oldPassword123"),
                AuthResponse.class
        );

        User user = userRepository.findByEmail(email).orElseThrow();
        String token = passwordResetTokenService.createToken(user);

        // Submit password reset
        String newPassword = "newStrongPassword456";
        ResponseEntity<MessageResponse> resetResponse = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest(token, newPassword),
                MessageResponse.class
        );

        assertThat(resetResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resetResponse.getBody()).isNotNull();
        assertThat(resetResponse.getBody().success()).isTrue();

        // Old password must fail
        ResponseEntity<String> oldLogin = restTemplate.postForEntity(
                "/api/auth/login",
                new LoginRequest(email, "oldPassword123"),
                String.class
        );
        assertThat(oldLogin.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        // New password must succeed
        ResponseEntity<AuthResponse> newLogin = restTemplate.postForEntity(
                "/api/auth/login",
                new LoginRequest(email, newPassword),
                AuthResponse.class
        );
        assertThat(newLogin.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(newLogin.getBody()).isNotNull();
        assertThat(newLogin.getBody().user().email()).isEqualTo(email);
    }

    @Test
    void simultaneousResetRequestsCanConsumeTheTokenOnlyOnce() throws Exception {
        String email = "concurrent.reset." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity("/api/auth/register",
                new RegisterRequest("Concurrent Reset", email, "oldPassword123"), AuthResponse.class);
        String token = passwordResetTokenService.createToken(userRepository.findByEmail(email).orElseThrow());
        CountDownLatch start = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            var first = executor.submit(() -> {
                start.await();
                return restTemplate.postForEntity("/api/auth/reset-password",
                        new ResetPasswordRequest(token, "firstNewPassword123"), String.class).getStatusCode();
            });
            var second = executor.submit(() -> {
                start.await();
                return restTemplate.postForEntity("/api/auth/reset-password",
                        new ResetPasswordRequest(token, "secondNewPassword123"), String.class).getStatusCode();
            });
            start.countDown();
            assertThat(java.util.List.of(first.get(15, TimeUnit.SECONDS), second.get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(HttpStatus.OK, HttpStatus.BAD_REQUEST);
        }
    }

    @Test
    void passwordResetRevokesExistingAccessAndRefreshTokens() {
        String email = "revoked.sessions." + System.nanoTime() + "@example.test";
        AuthResponse old = restTemplate.postForEntity("/api/auth/register",
                new RegisterRequest("Session reset", email, "oldPassword123"), AuthResponse.class).getBody();
        String reset = passwordResetTokenService.createToken(userRepository.findByEmail(email).orElseThrow());
        assertThat(passwordResetTokenService.resetPassword(reset, "newPassword456")).isTrue();
        var headers = new org.springframework.http.HttpHeaders();
        headers.setBearerAuth(old.token());
        assertThat(restTemplate.exchange("/api/projects", org.springframework.http.HttpMethod.GET,
                new org.springframework.http.HttpEntity<>(headers), String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(restTemplate.postForEntity("/api/auth/refresh", new AuthController.RefreshRequest(old.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        AuthResponse fresh = restTemplate.postForEntity("/api/auth/login", new LoginRequest(email, "newPassword456"),
                AuthResponse.class).getBody();
        headers.setBearerAuth(fresh.token());
        assertThat(restTemplate.exchange("/api/projects", org.springframework.http.HttpMethod.GET,
                new org.springframework.http.HttpEntity<>(headers), String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(restTemplate.postForEntity("/api/auth/refresh", new AuthController.RefreshRequest(fresh.refreshToken()),
                String.class).getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void resetPassword_consumedTokenCannotBeReused() {
        String email = "singleuse." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Single Use", email, "oldPassword123"),
                AuthResponse.class
        );

        User user = userRepository.findByEmail(email).orElseThrow();
        String token = passwordResetTokenService.createToken(user);

        // First consumption succeeds
        ResponseEntity<MessageResponse> first = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest(token, "firstNewPassword123"),
                MessageResponse.class
        );
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Second attempt with same token must fail
        ResponseEntity<String> second = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest(token, "secondAttemptPassword123"),
                String.class
        );
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(second.getBody()).contains("Invalid or expired password reset token");
    }

    @Test
    void resetPassword_invalidToken_returnsBadRequest() {
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest("completely-invalid-random-token", "newPassword123"),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).contains("Invalid or expired password reset token");
    }

    @Test
    void resetPassword_tooShortPassword_failsValidation() {
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest("dummy-token", "short"),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void resetPassword_storesOnlySha256Hash_neverRawToken() {
        String email = "hashcheck." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Hash Candidate", email, "oldPassword123"),
                AuthResponse.class
        );

        User user = userRepository.findByEmail(email).orElseThrow();
        String rawToken = passwordResetTokenService.createToken(user);
        String expectedHash = PasswordResetTokenService.hashToken(rawToken);

        // Verify that only the SHA-256 hash exists in the repository
        assertThat(tokenRepository.findByTokenHash(expectedHash)).isPresent();
        // The raw token itself is never stored as the hash
        assertThat(tokenRepository.findByTokenHash(rawToken)).isEmpty();

        // Validating via service works
        var recordOpt = passwordResetTokenService.validateToken(rawToken);
        assertThat(recordOpt).isPresent();
        assertThat(recordOpt.get().tokenHash()).isEqualTo(expectedHash);
    }

    @Test
    void resetPassword_expiredToken_fails() {
        String email = "expired." + System.nanoTime() + "@anlyzr.dev";
        restTemplate.postForEntity(
                "/api/auth/register",
                new RegisterRequest("Expired Candidate", email, "oldPassword123"),
                AuthResponse.class
        );

        User user = userRepository.findByEmail(email).orElseThrow();
        String token = passwordResetTokenService.createToken(user);

        // Force token expiration in database
        passwordResetTokenService.forceExpireToken(token);

        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/auth/reset-password",
                new ResetPasswordRequest(token, "newPassword123"),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).contains("Invalid or expired password reset token");
    }
}
