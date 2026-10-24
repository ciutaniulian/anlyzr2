package dev.anlyzr.api.auth;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class PasswordResetTokenService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetTokenService.class);
    private static final Duration TOKEN_TTL = Duration.ofMinutes(15);
    private final SecureRandom secureRandom = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordResetTokenRepository tokenRepository;
    private final OperationalAuditService audit;

    public record ResetTokenRecord(
            String tokenHash,
            String userId,
            String email,
            Instant expiresAt,
            boolean used
    ) {}

    public PasswordResetTokenService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            PasswordResetTokenRepository tokenRepository,
            OperationalAuditService audit
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenRepository = tokenRepository;
        this.audit = audit;
    }

    /**
     * Creates a cryptographically secure, time-limited reset token for the given user.
     * Persists ONLY the SHA-256 hash of the token in the database, never the raw token.
     * Returns the raw token to be delivered securely to the user.
     */
    @Transactional
    public String createToken(User user) {
        purgeExpired();

        byte[] randomBytes = new byte[32];
        secureRandom.nextBytes(randomBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);
        String tokenHash = hashToken(rawToken);

        Instant expiresAt = Instant.now().plus(TOKEN_TTL);

        PasswordResetToken entity = new PasswordResetToken();
        entity.setTokenHash(tokenHash);
        entity.setUserId(user.getId());
        entity.setEmail(user.getEmail());
        entity.setExpiresAt(expiresAt);
        entity.setUsed(false);

        tokenRepository.save(entity);
        audit.record(user.getId(), null, "AUTH_PASSWORD_RESET_REQUESTED", "USER", user.getId(), "SUCCEEDED");

        log.debug("Created persistent password reset token for userId={} with expiration={}", user.getId(), expiresAt);
        return rawToken;
    }

    /**
     * Validates a raw token by hashing it and looking up the corresponding persistent record.
     */
    @Transactional(readOnly = true)
    public Optional<ResetTokenRecord> validateToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return Optional.empty();
        }

        String tokenHash = hashToken(rawToken.trim());
        Optional<PasswordResetToken> entityOpt = tokenRepository.findByTokenHash(tokenHash);
        if (entityOpt.isEmpty()) {
            return Optional.empty();
        }

        PasswordResetToken entity = entityOpt.get();
        if (entity.isUsed() || Instant.now().isAfter(entity.getExpiresAt())) {
            return Optional.empty();
        }

        return Optional.of(new ResetTokenRecord(
                entity.getTokenHash(),
                entity.getUserId(),
                entity.getEmail(),
                entity.getExpiresAt(),
                entity.isUsed()
        ));
    }

    /**
     * Consumes the token and updates the user's password in a single atomic transaction.
     * Invalidates the token (used = true) so it cannot be replayed.
     */
    @Transactional
    public boolean resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            return false;
        }

        String tokenHash = hashToken(rawToken.trim());
        Optional<PasswordResetToken> entityOpt = tokenRepository.findByTokenHashForUpdate(tokenHash);
        if (entityOpt.isEmpty()) {
            return false;
        }

        PasswordResetToken entity = entityOpt.get();
        if (entity.isUsed() || Instant.now().isAfter(entity.getExpiresAt())) {
            return false;
        }

        Optional<User> userOpt = userRepository.findByIdForUpdate(entity.getUserId());
        if (userOpt.isEmpty()) {
            return false;
        }

        User user = userOpt.get();
        user.setPassword(passwordEncoder.encode(newPassword));
        user.setSessionVersion(user.getSessionVersion() + 1);
        userRepository.save(user);

        entity.setUsed(true);
        tokenRepository.save(entity);
        audit.record(user.getId(), null, "AUTH_PASSWORD_RESET_COMPLETED", "USER", user.getId(), "SUCCEEDED");
        log.info("Password successfully reset for userId={}", user.getId());
        return true;
    }

    @Transactional
    public void purgeExpired() {
        try {
            tokenRepository.deleteExpiredOrUsed(Instant.now());
        } catch (Exception e) {
            log.warn("Non-critical error purging expired reset tokens: {}", e.getMessage());
        }
    }

    /**
     * Computes a deterministic SHA-256 hash of the raw token.
     */
    public static String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.trim().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", e);
        }
    }

    // Package-private helper for integration testing
    @Transactional
    void forceExpireToken(String rawToken) {
        String tokenHash = hashToken(rawToken);
        tokenRepository.findByTokenHash(tokenHash).ifPresent(entity -> {
            entity.setExpiresAt(Instant.now().minusSeconds(60));
            tokenRepository.save(entity);
        });
    }
}
