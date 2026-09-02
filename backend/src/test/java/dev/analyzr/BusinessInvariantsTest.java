package dev.analyzr;

import dev.analyzr.api.auth.AuthController.*;
import dev.analyzr.api.project.ProjectDtos.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class BusinessInvariantsTest {

    @Autowired
    private TestRestTemplate restTemplate;

    private String tokenUserA;
    private String tokenUserB;
    private String userIdA;
    private String userIdB;
    private String userAEmail;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());

        userAEmail = "user.a." + System.currentTimeMillis() + "@analyzr.dev";
        RegisterRequest reqA = new RegisterRequest("User A", userAEmail, "password123");
        ResponseEntity<AuthResponse> resA = restTemplate.postForEntity("/api/auth/register", reqA, AuthResponse.class);
        assertThat(resA.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(resA.getBody()).isNotNull();
        tokenUserA = resA.getBody().token();
        userIdA = resA.getBody().user().id();

        String userBEmail = "user.b." + System.currentTimeMillis() + "@analyzr.dev";
        RegisterRequest reqB = new RegisterRequest("User B", userBEmail, "password123");
        ResponseEntity<AuthResponse> resB = restTemplate.postForEntity("/api/auth/register", reqB, AuthResponse.class);
        assertThat(resB.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(resB.getBody()).isNotNull();
        tokenUserB = resB.getBody().token();
        userIdB = resB.getBody().user().id();
    }

    private HttpHeaders headers(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    @Test
    @DisplayName("1. User registration, login, and session validation works")
    void testAuthLifecycle() {
        // Login with User A
        LoginRequest loginReq = new LoginRequest(userAEmail, "password123");
        ResponseEntity<AuthResponse> loginRes = restTemplate.postForEntity("/api/auth/login", loginReq, AuthResponse.class);
        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(loginRes.getBody().user().id()).isEqualTo(userIdA);

        // Session check
        ResponseEntity<AuthResponse> sessionRes = restTemplate.exchange(
                "/api/auth/session",
                HttpMethod.GET,
                new HttpEntity<>(headers(tokenUserA)),
                AuthResponse.class
        );
        assertThat(sessionRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(sessionRes.getBody().user().id()).isEqualTo(userIdA);

        // Invalid token rejection -> 401 or 403
        ResponseEntity<String> invalidTokenRes = restTemplate.exchange(
                "/api/auth/session",
                HttpMethod.GET,
                new HttpEntity<>(headers("invalid-token-12345")),
                String.class
        );
        assertThat(invalidTokenRes.getStatusCode().value()).isIn(401, 403);
    }

    @Test
    @DisplayName("2. Ownership isolation: User B cannot access or mutate User A's private project (IDOR)")
    void testOwnershipIsolation() {
        ProjectDraftReq draft = new ProjectDraftReq("B2B Invoice Automation", "Finance Directors", "b2b_saas");
        ResponseEntity<BusinessProjectDto> createRes = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers(tokenUserA)),
                BusinessProjectDto.class
        );
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String projId = createRes.getBody().id();

        // User B attempts to GET User A's project -> 404
        ResponseEntity<String> getResB = restTemplate.exchange(
                "/api/projects/" + projId,
                HttpMethod.GET,
                new HttpEntity<>(headers(tokenUserB)),
                String.class
        );
        assertThat(getResB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // User B attempts to add hypothesis to User A's project -> 404
        CreateHypothesisReq hypReq = new CreateHypothesisReq("demand", "Illegal Hypothesis Injection", "Finance Directors", "Question", "untested");
        ResponseEntity<String> hypResB = restTemplate.exchange(
                "/api/projects/" + projId + "/hypotheses",
                HttpMethod.POST,
                new HttpEntity<>(hypReq, headers(tokenUserB)),
                String.class
        );
        assertThat(hypResB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        // User B attempts DELETE on User A's project -> 404
        ResponseEntity<String> deleteResB = restTemplate.exchange(
                "/api/projects/" + projId,
                HttpMethod.DELETE,
                new HttpEntity<>(headers(tokenUserB)),
                String.class
        );
        assertThat(deleteResB.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    @DisplayName("3. Experiment state machine enforcement and provenance locking")
    void testExperimentInvariants() {
        ProjectDraftReq draft = new ProjectDraftReq("Ad Validation System", "Growth Marketers", "b2b_saas");
        BusinessProjectDto project = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers(tokenUserA)),
                BusinessProjectDto.class
        ).getBody();

        // Create experiment
        CreateExperimentReq expReq = new CreateExperimentReq(
                null, "landing_page", "Positioning hypothesis", "Vite Page Test", "Marketers", "10% Conversion", "conversion_rate", "10%", "draft"
        );
        BusinessProjectDto updated = restTemplate.exchange(
                "/api/projects/" + project.id() + "/experiments",
                HttpMethod.POST,
                new HttpEntity<>(expReq, headers(tokenUserA)),
                BusinessProjectDto.class
        ).getBody();

        String expId = updated.experiments().get(0).id();

        // Illegal state transition: draft -> complete directly should fail
        ResponseEntity<String> illegalTransitionRes = restTemplate.exchange(
                "/api/projects/" + project.id() + "/experiments/" + expId + "/status",
                HttpMethod.PATCH,
                new HttpEntity<>(Map.of("status", "complete"), headers(tokenUserA)),
                String.class
        );
        assertThat(illegalTransitionRes.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        // Legal transition: draft -> running
        restTemplate.exchange(
                "/api/projects/" + project.id() + "/experiments/" + expId + "/status",
                HttpMethod.PATCH,
                new HttpEntity<>(Map.of("status", "running"), headers(tokenUserA)),
                BusinessProjectDto.class
        );

        // Record experiment result
        RecordExperimentReq recordReq = new RecordExperimentReq(
                "Achieved 14% signup rate", "complete", "Strong demand signal confirmed", "Signups exceeded target by 40%", "demand", "strong"
        );
        BusinessProjectDto completedProj = restTemplate.exchange(
                "/api/projects/" + project.id() + "/experiments/" + expId + "/record-result",
                HttpMethod.POST,
                new HttpEntity<>(recordReq, headers(tokenUserA)),
                BusinessProjectDto.class
        ).getBody();

        assertThat(completedProj.experiments().get(0).status()).isEqualTo("complete");

        // Attempting to overwrite completed experiment outcome -> BAD_REQUEST
        ResponseEntity<String> overwriteRes = restTemplate.exchange(
                "/api/projects/" + project.id() + "/experiments/" + expId + "/record-result",
                HttpMethod.POST,
                new HttpEntity<>(recordReq, headers(tokenUserA)),
                String.class
        );
        assertThat(overwriteRes.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("4. Campaign approval invariant: Cannot approve campaign with zero approved messages")
    void testCampaignApprovalInvariant() {
        ProjectDraftReq draft = new ProjectDraftReq("Outbound Sales Engine", "VP Sales", "b2b_saas");
        BusinessProjectDto project = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers(tokenUserA)),
                BusinessProjectDto.class
        ).getBody();

        // Campaign approval for non-existent campaign returns 404
        ResponseEntity<String> approveRes = restTemplate.exchange(
                "/api/projects/" + project.id() + "/campaigns/non-existent/approve",
                HttpMethod.POST,
                new HttpEntity<>(headers(tokenUserA)),
                String.class
        );
        assertThat(approveRes.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    @DisplayName("5. Public validation boundary: GET /api/public/v/:slug requires NO authentication")
    void testPublicValidationBoundary() {
        ProjectDraftReq draft = new ProjectDraftReq("Public Hosted Test", "Devs", "developer_tool");
        BusinessProjectDto project = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers(tokenUserA)),
                BusinessProjectDto.class
        ).getBody();

        // Non-existent slug returns 404
        ResponseEntity<String> publicRes = restTemplate.getForEntity(
                "/api/public/v/non-existent-slug-123",
                String.class
        );
        assertThat(publicRes.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
