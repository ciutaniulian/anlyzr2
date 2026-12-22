package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.user.McpApiToken;
import dev.anlyzr.domain.user.McpApiTokenRepository;
import dev.anlyzr.domain.user.McpDeviceAuthChallenge;
import dev.anlyzr.domain.user.McpDeviceAuthChallengeRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.mcp.McpAuditEvent;
import dev.anlyzr.mcp.McpAuditEventRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:mcp-device-auth-test;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class McpDeviceAuthIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private McpDeviceAuthChallengeRepository challenges;
    @Autowired private McpApiTokenRepository apiTokens;
    @Autowired private McpApiTokenService apiTokenService;
    @Autowired private McpAuditEventRepository mcpAuditEvents;
    @Autowired private JdbcTemplate jdbc;

    private User founder;
    private String bearerToken;

    @BeforeEach
    void setUp() {
        founder = new User();
        founder.setId(UUID.randomUUID().toString());
        founder.setName("Device Auth Founder");
        founder.setEmail("device-auth-" + UUID.randomUUID() + "@anlyzr.test");
        founder.setPassword(passwordEncoder.encode("CorrectPassword123!"));
        founder.setRole("founder");
        founder = users.saveAndFlush(founder);
        bearerToken = jwtUtil.generateToken(founder.getId(), founder.getEmail(), founder.getSessionVersion());
    }

    @Test
    void fullDeviceAuthFlowIssuesRealMcpTokenOnRedemptionWithZeroPlaintextPersistenceAndRejectsReplay() throws Exception {
        // 1. Start device auth challenge (public endpoint)
        MvcResult startResult = mvc.perform(post("/api/auth/mcp-device/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "clientName", "Cursor IDE MCP",
                                "scopes", List.of("mcp:read", "mcp:write")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deviceCode").isNotEmpty())
                .andExpect(jsonPath("$.userCode").isNotEmpty())
                .andExpect(jsonPath("$.clientName").value("Cursor IDE MCP"))
                .andExpect(jsonPath("$.verificationUri").isNotEmpty())
                .andExpect(jsonPath("$.verificationUriComplete").isNotEmpty())
                .andExpect(jsonPath("$.expiresIn").value(600))
                .andExpect(jsonPath("$.intervalSeconds").value(2))
                .andReturn();

        JsonNode startJson = json.readTree(startResult.getResponse().getContentAsString());
        String challengeId = startJson.get("challengeId").asText();
        String deviceCode = startJson.get("deviceCode").asText();
        String userCode = startJson.get("userCode").asText();
        assertThat(userCode).matches("[A-Z0-9]{4}-[A-Z0-9]{4}");
        assertThat(startJson.get("verificationUriComplete").asText()).endsWith("/mcp-auth?code=" + userCode);

        // Verify raw deviceCode is hashed in DB and never stored in plaintext
        McpDeviceAuthChallenge storedBeforeApproval = challenges.findById(challengeId).orElseThrow();
        assertThat(storedBeforeApproval.getDeviceCodeHash()).isEqualTo(McpDeviceAuthService.sha256(deviceCode));
        assertThat(storedBeforeApproval.getDeviceCodeHash()).isNotEqualTo(deviceCode);
        assertThat(storedBeforeApproval.getStatus()).isEqualTo("pending");
        assertThat(storedBeforeApproval.getIssuedTokenId()).isNull();

        // 2. Poll token while still pending -> 202 Accepted (authorization_pending)
        mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", deviceCode))))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.status").value("pending"))
                .andExpect(jsonPath("$.error").value("authorization_pending"))
                .andExpect(jsonPath("$.apiKey").doesNotExist());

        // 3. Inspect challenge via /verify (accepts lowercase unhyphenated code too)
        String unformattedCode = userCode.replace("-", "").toLowerCase(Locale.ROOT);
        mvc.perform(get("/api/auth/mcp-device/verify")
                        .param("code", unformattedCode)
                        .header("Authorization", "Bearer " + bearerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.challengeId").value(challengeId))
                .andExpect(jsonPath("$.userCode").value(userCode))
                .andExpect(jsonPath("$.clientName").value("Cursor IDE MCP"))
                .andExpect(jsonPath("$.status").value("pending"))
                .andExpect(jsonPath("$.expired").value(false));

        // 4. Approve challenge as authenticated user
        mvc.perform(post("/api/auth/mcp-device/approve")
                        .header("Authorization", "Bearer " + bearerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "userCode", unformattedCode,
                                "approved", true,
                                "decision", "approve"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("approved"))
                .andExpect(jsonPath("$.userCode").value(userCode));

        // Verify challenge is marked approved, with no token issued or persisted yet
        McpDeviceAuthChallenge storedAfterApproval = challenges.findById(challengeId).orElseThrow();
        assertThat(storedAfterApproval.getStatus()).isEqualTo("approved");
        assertThat(storedAfterApproval.getApprovedByUserId()).isEqualTo(founder.getId());
        assertThat(storedAfterApproval.getIssuedTokenId()).isNull();

        // 5. Redeem token via POST /api/auth/mcp-device/token
        MvcResult redeemResult = mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", deviceCode))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("redeemed"))
                .andExpect(jsonPath("$.apiKey").isNotEmpty())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.tokenId").isNotEmpty())
                .andExpect(jsonPath("$.userEmail").value(founder.getEmail()))
                .andReturn();

        JsonNode redeemJson = json.readTree(redeemResult.getResponse().getContentAsString());
        String apiKey = redeemJson.get("apiKey").asText();
        String tokenId = redeemJson.get("tokenId").asText();
        assertThat(apiKey).startsWith("anlyzr_");
        assertThat(redeemJson.get("token").asText()).isEqualTo(apiKey);

        // Verify issued token authenticates against McpApiTokenService
        Optional<McpApiToken> authenticatedToken = apiTokenService.authenticate(apiKey);
        assertThat(authenticatedToken).isPresent();
        assertThat(authenticatedToken.get().getId()).isEqualTo(tokenId);
        assertThat(authenticatedToken.get().getUserId()).isEqualTo(founder.getId());
        assertThat(McpApiTokenService.scopes(authenticatedToken.get())).containsExactlyInAnyOrder("mcp:read", "mcp:write");

        // Verify zero plaintext token or raw deviceCode persisted in database or audit logs
        McpDeviceAuthChallenge storedAfterRedeem = challenges.findById(challengeId).orElseThrow();
        assertThat(storedAfterRedeem.getStatus()).isEqualTo("redeemed");
        assertThat(storedAfterRedeem.getIssuedTokenId()).isEqualTo(tokenId);
        assertThat(storedAfterRedeem.getRedeemedAt()).isNotNull();

        McpApiToken persistedToken = apiTokens.findById(tokenId).orElseThrow();
        assertThat(persistedToken.getTokenHash()).isNotEqualTo(apiKey);

        List<McpAuditEvent> userMcpAudit = mcpAuditEvents.findByUserIdOrderByCreatedAtAsc(founder.getId());
        assertThat(userMcpAudit).extracting(McpAuditEvent::getEventType)
                .contains("DEVICE_AUTH_APPROVED", "TOKEN_ISSUED", "DEVICE_AUTH_REDEEMED");
        for (McpAuditEvent event : userMcpAudit) {
            assertThat(event.getId()).doesNotContain(apiKey, deviceCode);
            if (event.getToolName() != null) {
                assertThat(event.getToolName()).doesNotContain(apiKey, deviceCode);
            }
        }

        Integer leakedOperationalAuditCount = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE resource_id LIKE ? OR resource_id LIKE ?",
                Integer.class,
                "%" + apiKey + "%",
                "%" + deviceCode + "%"
        );
        assertThat(leakedOperationalAuditCount).isZero();

        // 6. Replay attempt with the same deviceCode -> 409 Conflict (already_redeemed)
        mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", deviceCode))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value("redeemed"))
                .andExpect(jsonPath("$.error").value("already_redeemed"))
                .andExpect(jsonPath("$.apiKey").doesNotExist());
    }

    @Test
    void deniedChallengeRejectsTokenExchangeAndLogsDenialAudit() throws Exception {
        MvcResult startResult = mvc.perform(post("/api/auth/mcp-device/start"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode startJson = json.readTree(startResult.getResponse().getContentAsString());
        String deviceCode = startJson.get("deviceCode").asText();
        String userCode = startJson.get("userCode").asText();

        mvc.perform(post("/api/auth/mcp-device/approve")
                        .header("Authorization", "Bearer " + bearerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "userCode", userCode,
                                "approved", false,
                                "decision", "deny"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("denied"));

        mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", deviceCode))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value("denied"))
                .andExpect(jsonPath("$.error").value("access_denied"))
                .andExpect(jsonPath("$.apiKey").doesNotExist());

        List<McpAuditEvent> userMcpAudit = mcpAuditEvents.findByUserIdOrderByCreatedAtAsc(founder.getId());
        assertThat(userMcpAudit).extracting(McpAuditEvent::getEventType)
                .contains("DEVICE_AUTH_DENIED");
    }

    @Test
    void expiredChallengeCannotBeApprovedOrRedeemed() throws Exception {
        MvcResult startResult = mvc.perform(post("/api/auth/mcp-device/start"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode startJson = json.readTree(startResult.getResponse().getContentAsString());
        String challengeId = startJson.get("challengeId").asText();
        String deviceCode = startJson.get("deviceCode").asText();
        String userCode = startJson.get("userCode").asText();

        // Force expiration in DB
        McpDeviceAuthChallenge challenge = challenges.findById(challengeId).orElseThrow();
        challenge.setExpiresAt(Instant.now().minusSeconds(5));
        challenges.saveAndFlush(challenge);

        // Verify endpoint reports expired
        mvc.perform(get("/api/auth/mcp-device/verify")
                        .param("code", userCode)
                        .header("Authorization", "Bearer " + bearerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("expired"))
                .andExpect(jsonPath("$.expired").value(true));

        // Approval of expired challenge is rejected with 400
        mvc.perform(post("/api/auth/mcp-device/approve")
                        .header("Authorization", "Bearer " + bearerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("userCode", userCode, "approved", true))))
                .andExpect(status().isBadRequest());

        // Token polling on expired challenge is rejected with 400 (expired_token)
        mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", deviceCode))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value("expired"))
                .andExpect(jsonPath("$.error").value("expired_token"));
    }

    @Test
    void unauthenticatedApproveAndVerifyAreRejectedAndInvalidScopesOrUnknownCodesFailCleanly() throws Exception {
        MvcResult startResult = mvc.perform(post("/api/auth/mcp-device/start"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode startJson = json.readTree(startResult.getResponse().getContentAsString());
        String userCode = startJson.get("userCode").asText();

        // Unauthenticated approve -> 401
        mvc.perform(post("/api/auth/mcp-device/approve")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("userCode", userCode, "approved", true))))
                .andExpect(status().isUnauthorized());

        // Unauthenticated verify -> 401
        mvc.perform(get("/api/auth/mcp-device/verify").param("code", userCode))
                .andExpect(status().isUnauthorized());

        // Invalid scope on start -> 400
        mvc.perform(post("/api/auth/mcp-device/start")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("scopes", List.of("mcp:admin")))))
                .andExpect(status().isBadRequest());

        // Unknown deviceCode on token -> 400 invalid_grant
        mvc.perform(post("/api/auth/mcp-device/token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("deviceCode", "nonexistent-device-code"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("invalid_grant"));
    }
}
