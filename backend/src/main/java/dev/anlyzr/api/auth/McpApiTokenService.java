package dev.anlyzr.api.auth;

import dev.anlyzr.domain.user.McpApiToken;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import dev.anlyzr.mcp.McpAuditService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class McpApiTokenService {
    private static final Set<String> ALLOWED_SCOPES = Set.of("mcp:read", "mcp:write");
    private static final SecureRandom RANDOM = new SecureRandom();
    private final McpApiTokenRepository tokens;
    private final McpAuditService audit;

    public McpApiTokenService(McpApiTokenRepository tokens, McpAuditService audit) {
        this.tokens = tokens;
        this.audit = audit;
    }

    public record TokenMetadata(String id, String name, List<String> scopes, Instant createdAt,
                                Instant expiresAt, Instant revokedAt) {}
    public record TokenIssued(String id, String name, List<String> scopes, Instant createdAt,
                              Instant expiresAt, Instant revokedAt, String apiKey) {}

    @Transactional(readOnly = true)
    public List<TokenMetadata> list(String userId) {
        return tokens.findByUserIdOrderByCreatedAtDesc(userId).stream().map(McpApiTokenService::metadata).toList();
    }

    @Transactional
    public TokenIssued issue(String userId, String name, List<String> requestedScopes, Instant requestedExpiry) {
        String label = name == null || name.isBlank() ? "MCP connection" : name.trim();
        if (label.length() > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Token name is too long");
        Set<String> scopes = requestedScopes == null || requestedScopes.isEmpty()
                ? Set.of("mcp:read") : new HashSet<>(requestedScopes);
        if (!ALLOWED_SCOPES.containsAll(scopes) || !scopes.contains("mcp:read")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid MCP scopes");
        }
        Instant now = Instant.now();
        Instant expiresAt = requestedExpiry == null ? now.plus(Duration.ofDays(90)) : requestedExpiry;
        if (!expiresAt.isAfter(now) || expiresAt.isAfter(now.plus(Duration.ofDays(365)))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Token expiry must be within the next 365 days");
        }
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String plaintext = "anlyzr_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        McpApiToken token = new McpApiToken();
        token.setId(UUID.randomUUID().toString());
        token.setUserId(userId);
        token.setName(label);
        token.setTokenHash(sha256(plaintext));
        token.setScopes(String.join(",", new TreeSet<>(scopes)));
        token.setCreatedAt(now);
        token.setExpiresAt(expiresAt);
        tokens.saveAndFlush(token);
        audit.tokenIssued(userId, token.getId());
        return new TokenIssued(token.getId(), label, List.copyOf(new TreeSet<>(scopes)), now, expiresAt, null, plaintext);
    }

    @Transactional
    public void revoke(String userId, String tokenId) {
        McpApiToken token = tokens.findByIdAndUserId(tokenId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Token not found"));
        if (token.getRevokedAt() == null) {
            token.setRevokedAt(Instant.now());
            audit.tokenRevoked(userId, tokenId);
        }
    }

    @Transactional(readOnly = true)
    public Optional<McpApiToken> authenticate(String plaintext) {
        if (plaintext == null || !plaintext.startsWith("anlyzr_") || plaintext.length() > 100) return Optional.empty();
        return tokens.findByTokenHash(sha256(plaintext))
                .filter(token -> token.getRevokedAt() == null && token.getExpiresAt().isAfter(Instant.now()));
    }

    public static Set<String> scopes(McpApiToken token) {
        return Set.of(token.getScopes().split(","));
    }

    private static TokenMetadata metadata(McpApiToken token) {
        return new TokenMetadata(token.getId(), token.getName(), List.copyOf(new TreeSet<>(scopes(token))),
                token.getCreatedAt(), token.getExpiresAt(), token.getRevokedAt());
    }

    private static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
