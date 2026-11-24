package dev.anlyzr.api.auth;

import dev.anlyzr.common.IdGenerator;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.SharedRateLimiter;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.AuthenticatedUser;
import dev.anlyzr.security.JwtUtil;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    @org.springframework.beans.factory.annotation.Value("${anlyzr.auth.registration-enabled:true}")
    private boolean registrationEnabled = true;
    @org.springframework.beans.factory.annotation.Value("${anlyzr.auth.email-flows-enabled:true}")
    private boolean emailFlowsEnabled = true;
    @org.springframework.beans.factory.annotation.Value("${anlyzr.auth.rate-limit.per-account-login-max-requests:${ANLYZR_AUTH_LOGIN_RATE_LIMIT_PER_ACCOUNT:5}}")
    private int maxLoginRequestsPerAccount = 5;
    @org.springframework.beans.factory.annotation.Value("${anlyzr.auth.rate-limit.per-account-forgot-password-max-requests:${ANLYZR_AUTH_FORGOT_PASSWORD_RATE_LIMIT_PER_ACCOUNT:3}}")
    private int maxForgotPasswordRequestsPerAccount = 3;

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(AuthController.class);

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final PasswordResetTokenService passwordResetTokenService;
    private final EmailService emailService;
    private final dev.anlyzr.config.EmailProperties emailProperties;
    private final McpApiTokenService mcpApiTokens;
    private final OperationalAuditService audit;
    private final SharedRateLimiter rateLimiter;
    @Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;

    public AuthController(UserRepository userRepository, SubscriptionRepository subscriptionRepository,
                          PasswordEncoder passwordEncoder, JwtUtil jwtUtil,
                          PasswordResetTokenService passwordResetTokenService,
                          EmailService emailService,
                          dev.anlyzr.config.EmailProperties emailProperties,
                          McpApiTokenService mcpApiTokens, OperationalAuditService audit) {
        this(userRepository, subscriptionRepository, passwordEncoder, jwtUtil, passwordResetTokenService,
                emailService, emailProperties, mcpApiTokens, audit, null);
    }

    @Autowired
    public AuthController(UserRepository userRepository, SubscriptionRepository subscriptionRepository,
                          PasswordEncoder passwordEncoder, JwtUtil jwtUtil,
                          PasswordResetTokenService passwordResetTokenService,
                          EmailService emailService,
                          dev.anlyzr.config.EmailProperties emailProperties,
                          McpApiTokenService mcpApiTokens, OperationalAuditService audit,
                          @Autowired(required = false) SharedRateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
        this.passwordResetTokenService = passwordResetTokenService;
        this.emailService = emailService;
        this.emailProperties = emailProperties;
        this.mcpApiTokens = mcpApiTokens;
        this.audit = audit;
        this.rateLimiter = rateLimiter;
    }

    // Request/Response DTOs as records
    public record ForgotPasswordRequest(
        @NotBlank(message = "Email is required") @Email(message = "Must be a valid email") String email
    ) {}

    public record ResetPasswordRequest(
        @NotBlank(message = "Token is required") String token,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters") String password
    ) {}

    public record MessageResponse(String message, boolean success) {}
    public record RegisterRequest(
        @NotBlank(message = "Name is required") @Size(max = 255) String name,
        @NotBlank(message = "Email is required") @Email(message = "Must be a valid email") String email,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters") String password
    ) {}

    public record LoginRequest(
        @NotBlank(message = "Email is required") @Email(message = "Must be a valid email") String email,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters") String password
    ) {}

    public record AuthResponse(AuthUserDto user, String token, String refreshToken, String expiresAt) {}

    public record AuthUserDto(String id, String name, String email, String role, String createdAt) {}

    public record LogoutResponse(boolean success) {}

    public record IssueMcpTokenRequest(String name, java.util.List<String> scopes, Instant expiresAt) {}

    public record RefreshRequest(@NotBlank(message = "Refresh token is required") String refreshToken) {}

    public record AccessTokenResponse(String token, String expiresAt) {}

    @GetMapping("/api-keys")
    public java.util.List<McpApiTokenService.TokenMetadata> listApiKeys(@AuthenticationPrincipal AuthenticatedUser authUser) {
        if (authUser == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        return mcpApiTokens.list(authUser.userId());
    }

    @PostMapping("/api-keys")
    public ResponseEntity<McpApiTokenService.TokenIssued> issueApiKey(
            @AuthenticationPrincipal AuthenticatedUser authUser, @RequestBody IssueMcpTokenRequest request) {
        if (authUser == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        return ResponseEntity.status(HttpStatus.CREATED).body(
                mcpApiTokens.issue(authUser.userId(), request.name(), request.scopes(), request.expiresAt()));
    }

    @DeleteMapping("/api-keys/{tokenId}")
    public ResponseEntity<Void> revokeApiKey(@AuthenticationPrincipal AuthenticatedUser authUser,
                                              @PathVariable String tokenId) {
        if (authUser == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        mcpApiTokens.revoke(authUser.userId(), tokenId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/register")
    @Transactional
    public ResponseEntity<AuthResponse> register(@RequestBody @Valid RegisterRequest req) {
        if (!registrationEnabled) throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                "Registration is closed. Ask the operator for a test account.");
        String normalizedEmail = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        User user = new User();
        user.setId(IdGenerator.newId());
        user.setName(req.name().trim());
        user.setEmail(normalizedEmail);
        user.setRole("founder");
        user.setPassword(passwordEncoder.encode(req.password()));
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        // Create free subscription
        Subscription sub = new Subscription();
        sub.setUserId(user.getId());
        sub.setTier("free");
        sub.setCreditsRemaining(25);
        sub.setCreditsTotal(25);
        subscriptionRepository.save(sub);
        audit.record(user.getId(), null, "AUTH_REGISTERED", "USER", user.getId(), "SUCCEEDED");
        if (metrics != null) metrics.recordUserRegistered();

        return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(user));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody @Valid LoginRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
        enforcePerAccountLimit("auth-login:" + normalizedEmail, maxLoginRequestsPerAccount,
                "Too many login attempts for this account. Please try again later.");
        User user = userRepository.findByEmail(normalizedEmail)
                .orElse(null);

        if (user == null || user.getPassword() == null || user.getPassword().isBlank()
                || !passwordEncoder.matches(req.password(), user.getPassword())) {
            audit.record(user != null ? user.getId() : null, null, "AUTH_LOGIN_FAILED",
                    user != null ? "USER" : null, user != null ? user.getId() : null, "DENIED");
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        audit.record(user.getId(), null, "AUTH_LOGIN_SUCCEEDED", "USER", user.getId(), "SUCCEEDED");
        return ResponseEntity.ok(buildAuthResponse(user));
    }

    @PostMapping("/oauth")
    public ResponseEntity<Void> oauthLogin() {
        // A provider name and email are not identity proof. Re-enable only with verified IdP tokens.
        throw new ResponseStatusException(HttpStatus.GONE, "Provider sign-in is unavailable; use email and password.");
    }

    @GetMapping("/session")
    public ResponseEntity<AuthResponse> session(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "No active session");
        }
        User user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return ResponseEntity.ok(buildAuthResponse(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<LogoutResponse> logout(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal != null && principal.userId() != null) {
            userRepository.findById(principal.userId()).ifPresent(user -> {
                user.setSessionVersion(user.getSessionVersion() + 1);
                userRepository.saveAndFlush(user);
            });
        }
        return ResponseEntity.ok(new LogoutResponse(true));
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<MessageResponse> forgotPassword(@RequestBody @Valid ForgotPasswordRequest req) {
        requireEmailFlowsEnabled();
        String normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
        enforcePerAccountLimit("auth-forgot:" + normalizedEmail, maxForgotPasswordRequestsPerAccount,
                "Too many password reset requests for this account. Please try again later.");
        userRepository.findByEmail(normalizedEmail).ifPresent(user -> {
            try {
                String token = passwordResetTokenService.createToken(user);
                String resetUrl = emailProperties.getAppBaseUrl() + "/forgot-password?token=" + token;
                emailService.sendPasswordResetEmail(user.getEmail(), token, resetUrl);
            } catch (RuntimeException failure) {
                // Delivery errors must not disclose account existence or provider payloads.
                log.warn("Password reset notification unavailable (type={})", failure.getClass().getSimpleName());
                try {
                    audit.record(user.getId(), null, "AUTH_PASSWORD_RESET_DELIVERY_FAILED", "USER", user.getId(), "FAILED");
                } catch (RuntimeException auditFailure) {
                    log.warn("Password reset delivery audit unavailable (type={})", auditFailure.getClass().getSimpleName());
                }
            }
        });

        // Always return 200 OK with the same message to mitigate email enumeration attacks
        return ResponseEntity.ok(new MessageResponse(
                "If that email address is registered, password reset instructions have been sent.",
                true
        ));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<MessageResponse> resetPassword(@RequestBody @Valid ResetPasswordRequest req) {
        requireEmailFlowsEnabled();
        boolean resetSuccess = passwordResetTokenService.resetPassword(req.token(), req.password());
        if (!resetSuccess) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired password reset token");
        }

        return ResponseEntity.ok(new MessageResponse(
                "Password has been reset successfully. You can now log in with your new password.",
                true
        ));
    }

    private void enforcePerAccountLimit(String key, int capacity, String message) {
        if (rateLimiter == null) {
            return;
        }
        SharedRateLimiter.Decision decision = rateLimiter.consume(key, capacity);
        if (!decision.allowed()) {
            HttpHeaders headers = new HttpHeaders();
            headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()));
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message) {
                @Override
                public HttpHeaders getHeaders() {
                    return headers;
                }
            };
        }
    }

    private void requireEmailFlowsEnabled() {
        if (!emailFlowsEnabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Password recovery is unavailable. Contact the operator.");
    }

    @PostMapping("/refresh")
    public ResponseEntity<AccessTokenResponse> refresh(@RequestBody @Valid RefreshRequest req) {
        if (!jwtUtil.isRefreshTokenValid(req.refreshToken())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired refresh token");
        }
        String userId = jwtUtil.extractUserId(req.refreshToken());
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        if (!jwtUtil.matchesSessionVersion(req.refreshToken(), user.getSessionVersion())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session was revoked; sign in again");
        }
        String newAccessToken = jwtUtil.generateToken(user.getId(), user.getEmail(), user.getSessionVersion());
        String expiresAt = java.time.Instant.now().plusMillis(jwtUtil.getExpirationMs()).toString();
        return ResponseEntity.ok(new AccessTokenResponse(newAccessToken, expiresAt));
    }

    public record OutreachStatusResponse(
            String providerStatus,
            String provider,
            int rateLimitPerHour,
            boolean trackingEnabled,
            int maxRetries,
            boolean inboundWebhookEnabled,
            boolean trackingSupported
    ) {}

    @GetMapping("/outreach-status")
    public ResponseEntity<OutreachStatusResponse> getOutreachStatus() {
        return ResponseEntity.ok(new OutreachStatusResponse(
                emailService.getOutreachProviderStatus().name(),
                emailProperties.getProvider(),
                emailProperties.getOutreachRateLimitPerHour(),
                emailProperties.isOutreachTrackingEnabled(),
                emailProperties.getOutreachMaxRetries(),
                emailProperties.isOutreachInboundWebhookEnabled(),
                true
        ));
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtUtil.generateToken(user.getId(), user.getEmail(), user.getSessionVersion());
        String refreshToken = jwtUtil.generateRefreshToken(user.getId(), user.getEmail(), user.getSessionVersion());
        Instant expiresAt = Instant.now().plusMillis(jwtUtil.getExpirationMs());
        AuthUserDto userDto = new AuthUserDto(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getCreatedAt() != null ? user.getCreatedAt().toString() : Instant.now().toString()
        );
        return new AuthResponse(userDto, token, refreshToken, expiresAt.toString());
    }
}
