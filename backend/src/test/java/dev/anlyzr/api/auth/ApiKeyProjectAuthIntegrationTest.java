package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
public class ApiKeyProjectAuthIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private McpApiTokenService mcpApiTokens;

    @Autowired
    private ObjectMapper objectMapper;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private User userA;
    private User userB;
    private String apiKeyA;
    private String apiKeyB;

    @BeforeEach
    void setUp() {
        userA = new User();
        userA.setName("API Key User A");
        userA.setEmail("apikey.usera." + System.nanoTime() + "@anlyzr.dev");
        userA.setPassword(passwordEncoder.encode("password123"));
        userA.setRole("founder");
        userRepository.save(userA);

        userB = new User();
        userB.setName("API Key User B");
        userB.setEmail("apikey.userb." + System.nanoTime() + "@anlyzr.dev");
        userB.setPassword(passwordEncoder.encode("password123"));
        userB.setRole("founder");
        userRepository.save(userB);

        apiKeyA = mcpApiTokens.issue(userA.getId(), "ChatGPT Action Key A", List.of("mcp:read", "mcp:write"), null).apiKey();
        apiKeyB = mcpApiTokens.issue(userB.getId(), "ChatGPT Action Key B", List.of("mcp:read", "mcp:write"), null).apiKey();
    }

    private String getBaseUrl() {
        return "http://localhost:" + port;
    }

    @Test
    @DisplayName("Unauthenticated request to /api/projects returns 401")
    void unauthenticatedRequestReturns401() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .GET().build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("Invalid X-API-Key returns 401")
    void invalidApiKeyReturns401() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("X-API-Key", "anlyzr_invalid_token_123456789")
                .GET().build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(401);
    }

    @Test
    @DisplayName("Valid X-API-Key authenticates /api/projects list")
    void validApiKeyAuthenticatesListProjects() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("X-API-Key", apiKeyA)
                .GET().build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
        assertThat(resp.body()).startsWith("[");
    }

    @Test
    @DisplayName("Valid X-API-Key creates project via POST /api/projects")
    void validApiKeyCreatesProject() throws Exception {
        ProjectDraftReq draft = new ProjectDraftReq(
                "AI powered legal research assistant",
                "Solo practitioners",
                "b2b_saas"
        );
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("X-API-Key", apiKeyA)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(draft)))
                .build();

        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(201);

        BusinessProjectDto created = objectMapper.readValue(resp.body(), BusinessProjectDto.class);
        assertThat(created.originalIdea()).isEqualTo("AI powered legal research assistant");
        assertThat(created.targetCustomer()).isEqualTo("Solo practitioners");
        assertThat(created.workspaceOwnerId()).isEqualTo(userA.getId());
    }

    @Test
    void readOnlyKeyCanReadButCannotCreateEditOrDeleteProjects() throws Exception {
        String readOnly = mcpApiTokens.issue(userA.getId(), "Read only", List.of("mcp:read"), null).apiKey();
        HttpRequest create = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("X-API-Key", apiKeyA).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"idea\":\"Protected project\",\"targetCustomer\":\"Teams\"}")).build();
        var created = objectMapper.readTree(httpClient.send(create, HttpResponse.BodyHandlers.ofString()).body());
        String projectUrl = getBaseUrl() + "/api/projects/" + created.path("id").asText();
        assertThat(httpClient.send(HttpRequest.newBuilder(URI.create(projectUrl)).header("X-API-Key", readOnly)
                .GET().build(), HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(200);
        for (String method : List.of("POST", "PATCH", "DELETE")) {
            String url = "POST".equals(method) ? getBaseUrl() + "/api/projects" : projectUrl;
            // Both supported credential headers must enforce the same scopes.
            for (boolean bearer : List.of(false, true)) {
                HttpRequest request = HttpRequest.newBuilder(URI.create(url))
                        .header(bearer ? "Authorization" : "X-API-Key", bearer ? "Bearer " + readOnly : readOnly)
                        .header("Content-Type", "application/json")
                        .method(method, HttpRequest.BodyPublishers.ofString("{\"idea\":\"Unwanted write\",\"targetCustomer\":\"Teams\",\"name\":\"Changed\"}"))
                        .build();
                assertThat(httpClient.send(request, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(403);
            }
        }
        var unchanged = httpClient.send(HttpRequest.newBuilder(URI.create(projectUrl)).header("X-API-Key", readOnly)
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(unchanged.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(unchanged.body()).path("originalIdea").asText()).isEqualTo("Protected project");
    }

    @Test
    @DisplayName("Bearer token with anlyzr_ prefix in Authorization header authenticates /api/projects")
    void bearerApiKeyAuthenticates() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("Authorization", "Bearer " + apiKeyA)
                .GET().build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
    }

    @Test
    @DisplayName("Tenant isolation: User A API key cannot access User B project")
    void tenantIsolationEnforced() throws Exception {
        // Create project as User B
        ProjectDraftReq draftB = new ProjectDraftReq(
                "User B Confidential Project",
                "Enterprise clients",
                "fintech"
        );
        HttpRequest createReq = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects"))
                .header("X-API-Key", apiKeyB)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(draftB)))
                .build();
        HttpResponse<String> createResp = httpClient.send(createReq, HttpResponse.BodyHandlers.ofString());
        assertThat(createResp.statusCode()).isEqualTo(201);
        BusinessProjectDto projectB = objectMapper.readValue(createResp.body(), BusinessProjectDto.class);

        // Attempt access using User A's API key
        HttpRequest accessReq = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/projects/" + projectB.id()))
                .header("X-API-Key", apiKeyA)
                .GET().build();
        HttpResponse<String> accessResp = httpClient.send(accessReq, HttpResponse.BodyHandlers.ofString());
        assertThat(accessResp.statusCode()).isEqualTo(404);
    }

    @Test
    @DisplayName("X-API-Key is rejected on non-permitted endpoints outside /api/projects and /api/mcp/")
    void apiKeyRejectedOnNonPermittedEndpoints() throws Exception {
        HttpRequest req = HttpRequest.newBuilder(URI.create(getBaseUrl() + "/api/subscription/portal"))
                .header("X-API-Key", apiKeyA)
                .GET().build();
        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(401);
    }
}
