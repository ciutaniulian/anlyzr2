package dev.anlyzr.api.auth;

import com.fasterxml.jackson.annotation.JsonInclude;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.user.McpDeviceAuthChallenge;
import dev.anlyzr.domain.user.McpDeviceAuthChallengeRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.mcp.McpAuditService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;

@Service
public class McpDeviceAuthService {
    private static final Set<String> ALLOWED_SCOPES = Set.of("mcp:read", "mcp:write");
    private static final List<String> DEFAULT_SCOPES = List.of("mcp:read", "mcp:write");
    private static final String DEFAULT_CLIENT_NAME = "Anlyzr MCP Bridge";
    private static final String USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final McpDeviceAuthChallengeRepository challenges;
    private final UserRepository users;
    private final McpApiTokenService mcpApiTokens;
    private final McpAuditService mcpAudit;
    private final OperationalAuditService operationalAudit;
    private final EmailProperties emailProperties;

    @Value("${anlyzr.auth.mcp-device.ttl-seconds:600}")
    private long ttlSeconds = 600;

    @Value("${anlyzr.auth.mcp-device.poll-interval-seconds:2}")
    private int pollIntervalSeconds = 2;

    public McpDeviceAuthService(
            McpDeviceAuthChallengeRepository challenges,
            UserRepository users,
            McpApiTokenService mcpApiTokens,
            McpAuditService mcpAudit,
            OperationalAuditService operationalAudit,
            EmailProperties emailProperties
    ) {
        this.challenges = challenges;
        this.users = users;
        this.mcpApiTokens = mcpApiTokens;
        this.mcpAudit = mcpAudit;
        this.operationalAudit = operationalAudit;
        this.emailProperties = emailProperties;
    }

    public record StartDeviceAuthRequest(String clientName, List<String> scopes) {}

    public record StartDeviceAuthResponse(
            String challengeId,
            String deviceCode,
            String userCode,
            String clientName,
            List<String> scopes,
            List<String> requestedScopes,
            String verificationUri,
            String verificationUriComplete,
            long expiresIn,
            int intervalSeconds,
            Instant expiresAt
    ) {}

    public record DeviceChallengeInfoResponse(
            String challengeId,
            String userCode,
            String clientName,
            List<String> scopes,
            List<String> requestedScopes,
            String status,
            Instant expiresAt,
            boolean expired
    ) {}

    public record ApproveDeviceAuthRequest(
            String userCode,
            String code,
            Boolean approved,
            String decision
    ) {}

    public record ApproveDeviceAuthResponse(
            String challengeId,
            String userCode,
            String clientName,
            List<String> scopes,
            List<String> requestedScopes,
            String status,
            Instant approvedAt,
            String message
    ) {}

    public record DeviceTokenRequest(String deviceCode) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DeviceTokenResponse(
            String status,
            String error,
            String message,
            String tokenId,
            String apiKey,
            String token,
            String tokenPrefix,
            String name,
            List<String> scopes,
            String userId,
            String userEmail,
            Instant createdAt,
            Instant expiresAt,
            Integer intervalSeconds
    ) {
        public static DeviceTokenResponse pending(int intervalSeconds, Instant expiresAt) {
            return new DeviceTokenResponse(
                    "pending",
                    "authorization_pending",
                    "Authorization is pending user approval in the browser.",
                    null, null, null, null, null, null, null, null, null,
                    expiresAt,
                    intervalSeconds
            );
        }

        public static DeviceTokenResponse redeemed(
                McpApiTokenService.TokenIssued issued,
                String tokenPrefix,
                String userId,
                String userEmail
        ) {
            return new DeviceTokenResponse(
                    "redeemed",
                    null,
                    null,
                    issued.id(),
                    issued.apiKey(),
                    issued.apiKey(),
                    tokenPrefix,
                    issued.name(),
                    issued.scopes(),
                    userId,
                    userEmail,
                    issued.createdAt(),
                    issued.expiresAt(),
                    null
            );
        }

        public static DeviceTokenResponse error(String status, String error, String message) {
            return new DeviceTokenResponse(
                    status,
                    error,
                    message,
                    null, null, null, null, null, null, null, null, null, null, null
            );
        }
    }

    @Transactional
    public StartDeviceAuthResponse startChallenge(StartDeviceAuthRequest request) {
        String clientName = request != null && request.clientName() != null && !request.clientName().isBlank()
                ? request.clientName().trim()
                : DEFAULT_CLIENT_NAME;
        if (clientName.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Client name must be at most 100 characters");
        }

        List<String> requestedScopes = request != null && request.scopes() != null && !request.scopes().isEmpty()
                ? request.scopes()
                : DEFAULT_SCOPES;
        Set<String> normalizedScopes = new TreeSet<>();
        for (String scope : requestedScopes) {
            if (scope == null || scope.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid MCP scopes");
            }
            normalizedScopes.add(scope.trim());
        }
        if (!ALLOWED_SCOPES.containsAll(normalizedScopes) || !normalizedScopes.contains("mcp:read")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid MCP scopes");
        }
        List<String> scopeList = List.copyOf(normalizedScopes);

        byte[] deviceBytes = new byte[32];
        RANDOM.nextBytes(deviceBytes);
        String rawDeviceCode = Base64.getUrlEncoder().withoutPadding().encodeToString(deviceBytes);
        String deviceCodeHash = sha256(rawDeviceCode);
        String userCode = generateUniqueUserCode();

        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(ttlSeconds);

        McpDeviceAuthChallenge challenge = new McpDeviceAuthChallenge();
        challenge.setId(UUID.randomUUID().toString());
        challenge.setDeviceCodeHash(deviceCodeHash);
        challenge.setUserCode(userCode);
        challenge.setClientName(clientName);
        challenge.setRequestedScopes(String.join(",", scopeList));
        challenge.setStatus("pending");
        challenge.setCreatedAt(now);
        challenge.setExpiresAt(expiresAt);
        challenges.saveAndFlush(challenge);

        operationalAudit.record(null, null, "MCP_DEVICE_AUTH_STARTED",
                "MCP_DEVICE_CHALLENGE", challenge.getId(), "SUCCEEDED");

        String baseUrl = emailProperties.getAppBaseUrl();
        String verificationUri = baseUrl + "/mcp-auth";
        String verificationUriComplete = verificationUri + "?code=" + userCode;

        return new StartDeviceAuthResponse(
                challenge.getId(),
                rawDeviceCode,
                userCode,
                clientName,
                scopeList,
                scopeList,
                verificationUri,
                verificationUriComplete,
                ttlSeconds,
                pollIntervalSeconds,
                expiresAt
        );
    }

    @Transactional(readOnly = true)
    public DeviceChallengeInfoResponse inspectChallenge(String rawUserCode) {
        String normalizedCode = normalizeUserCode(rawUserCode);
        if (normalizedCode.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "userCode is required");
        }
        McpDeviceAuthChallenge challenge = challenges.findByUserCode(normalizedCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Device authorization code not found"));
        Instant now = Instant.now();
        boolean expired = challenge.getExpiresAt().isBefore(now)
                && ("pending".equals(challenge.getStatus()) || "approved".equals(challenge.getStatus()));
        String effectiveStatus = expired ? "expired" : challenge.getStatus();
        List<String> scopes = parseScopes(challenge.getRequestedScopes());
        return new DeviceChallengeInfoResponse(
                challenge.getId(),
                challenge.getUserCode(),
                challenge.getClientName(),
                scopes,
                scopes,
                effectiveStatus,
                challenge.getExpiresAt(),
                expired
        );
    }

    @Transactional
    public ApproveDeviceAuthResponse decideChallenge(String userId, ApproveDeviceAuthRequest request) {
        if (userId == null || userId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Request body is required");
        }
        String rawCode = request.userCode() != null && !request.userCode().isBlank()
                ? request.userCode()
                : request.code();
        String normalizedCode = normalizeUserCode(rawCode);
        if (normalizedCode.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "userCode is required");
        }

        boolean approve = resolveApprovalDecision(request.approved(), request.decision());

        McpDeviceAuthChallenge challenge = challenges.findByUserCodeForUpdate(normalizedCode)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Device authorization code not found"));

        Instant now = Instant.now();
        if (challenge.getExpiresAt().isBefore(now)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Device authorization code has expired");
        }
        if (!"pending".equals(challenge.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Device authorization code has already been " + challenge.getStatus());
        }

        List<String> scopes = parseScopes(challenge.getRequestedScopes());
        challenge.setApprovedByUserId(userId);
        challenge.setApprovedAt(now);

        if (!approve) {
            challenge.setStatus("denied");
            challenges.saveAndFlush(challenge);
            mcpAudit.deviceChallengeDenied(userId, challenge.getId());
            operationalAudit.record(userId, null, "MCP_DEVICE_AUTH_DENIED",
                    "MCP_DEVICE_CHALLENGE", challenge.getId(), "DENIED");
            return new ApproveDeviceAuthResponse(
                    challenge.getId(),
                    challenge.getUserCode(),
                    challenge.getClientName(),
                    scopes,
                    scopes,
                    "denied",
                    now,
                    "Device authorization denied."
            );
        }

        challenge.setStatus("approved");
        challenges.saveAndFlush(challenge);
        mcpAudit.deviceChallengeApproved(userId, challenge.getId());
        operationalAudit.record(userId, null, "MCP_DEVICE_AUTH_APPROVED",
                "MCP_DEVICE_CHALLENGE", challenge.getId(), "SUCCEEDED");
        return new ApproveDeviceAuthResponse(
                challenge.getId(),
                challenge.getUserCode(),
                challenge.getClientName(),
                scopes,
                scopes,
                "approved",
                now,
                "Device authorization approved."
        );
    }

    @Transactional
    public ResponseEntity<DeviceTokenResponse> exchangeToken(DeviceTokenRequest request) {
        if (request == null || request.deviceCode() == null || request.deviceCode().isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(DeviceTokenResponse.error("invalid", "invalid_request", "deviceCode is required."));
        }

        String hash = sha256(request.deviceCode().trim());
        Optional<McpDeviceAuthChallenge> match = challenges.findByDeviceCodeHashForUpdate(hash);
        if (match.isEmpty()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(DeviceTokenResponse.error("invalid", "invalid_grant", "Invalid device authorization code."));
        }

        McpDeviceAuthChallenge challenge = match.get();
        Instant now = Instant.now();

        if ("redeemed".equals(challenge.getStatus())) {
            operationalAudit.record(challenge.getApprovedByUserId(), null, "MCP_DEVICE_AUTH_REPLAY_REJECTED",
                    "MCP_DEVICE_CHALLENGE", challenge.getId(), "DENIED");
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(DeviceTokenResponse.error("redeemed", "already_redeemed",
                            "This device authorization code has already been redeemed."));
        }

        if ("denied".equals(challenge.getStatus())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(DeviceTokenResponse.error("denied", "access_denied",
                            "The user denied the device authorization request."));
        }

        if (challenge.getExpiresAt().isBefore(now)) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(DeviceTokenResponse.error("expired", "expired_token",
                            "The device authorization code has expired."));
        }

        if ("pending".equals(challenge.getStatus())) {
            return ResponseEntity.status(HttpStatus.ACCEPTED)
                    .body(DeviceTokenResponse.pending(pollIntervalSeconds, challenge.getExpiresAt()));
        }

        if (!"approved".equals(challenge.getStatus()) || challenge.getApprovedByUserId() == null) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(DeviceTokenResponse.error("invalid", "invalid_grant",
                            "Device authorization challenge cannot be redeemed."));
        }

        User approvingUser = users.findById(challenge.getApprovedByUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Approving user no longer exists"));

        List<String> scopes = parseScopes(challenge.getRequestedScopes());

        // Single-use transition: mark redeemed and issue the MCP API token on the fly without persisting plaintext
        challenge.setStatus("redeemed");
        challenge.setRedeemedAt(now);
        McpApiTokenService.TokenIssued issued = mcpApiTokens.issue(
                approvingUser.getId(),
                challenge.getClientName(),
                scopes,
                null
        );
        challenge.setIssuedTokenId(issued.id());
        challenges.saveAndFlush(challenge);

        mcpAudit.deviceChallengeRedeemed(approvingUser.getId(), issued.id());
        operationalAudit.record(approvingUser.getId(), null, "MCP_DEVICE_AUTH_REDEEMED",
                "MCP_API_TOKEN", issued.id(), "SUCCEEDED");

        String tokenPrefix = issued.apiKey().substring(0, Math.min(15, issued.apiKey().length()));
        return ResponseEntity.ok(DeviceTokenResponse.redeemed(
                issued,
                tokenPrefix,
                approvingUser.getId(),
                approvingUser.getEmail()
        ));
    }

    static boolean resolveApprovalDecision(Boolean approved, String decision) {
        if (decision != null && !decision.isBlank()) {
            String normalized = decision.trim().toLowerCase(Locale.ROOT);
            if ("approve".equals(normalized) || "approved".equals(normalized)) {
                if (Boolean.FALSE.equals(approved)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Conflicting approval decision fields");
                }
                return true;
            }
            if ("deny".equals(normalized) || "denied".equals(normalized) || "reject".equals(normalized)) {
                if (Boolean.TRUE.equals(approved)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Conflicting approval decision fields");
                }
                return false;
            }
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "decision must be 'approve' or 'deny'");
        }
        if (approved != null) {
            return approved;
        }
        return true;
    }

    static String normalizeUserCode(String raw) {
        if (raw == null || raw.isBlank()) {
            return "";
        }
        String cleaned = raw.trim().toUpperCase(Locale.ROOT).replaceAll("[\\s-]+", "");
        if (cleaned.length() == 8 && cleaned.matches("[A-Z0-9]{8}")) {
            return cleaned.substring(0, 4) + "-" + cleaned.substring(4);
        }
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private String generateUniqueUserCode() {
        for (int attempt = 0; attempt < 16; attempt++) {
            StringBuilder sb = new StringBuilder(9);
            for (int i = 0; i < 8; i++) {
                if (i == 4) sb.append('-');
                int idx = RANDOM.nextInt(USER_CODE_ALPHABET.length());
                sb.append(USER_CODE_ALPHABET.charAt(idx));
            }
            String candidate = sb.toString();
            if (challenges.findByUserCode(candidate).isEmpty()) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate unique user code");
    }

    private static List<String> parseScopes(String scopesCsv) {
        if (scopesCsv == null || scopesCsv.isBlank()) {
            return DEFAULT_SCOPES;
        }
        Set<String> sorted = new TreeSet<>();
        for (String part : scopesCsv.split(",")) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) sorted.add(trimmed);
        }
        return List.copyOf(sorted);
    }

    static String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }
}
