package dev.anlyzr.research;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.project.dto.ResearchRequestDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "ANLYZR_RESEARCH_RATE_LIMIT_PER_WORKSPACE=2")
@ActiveProfiles("dev")
class MarketResearchIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private ProjectService projectService;

    private String authToken;
    private String ownerId;
    private String projectId;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());

        String email = "researcher." + System.currentTimeMillis() + "@anlyzr.dev";
        RegisterRequest registerReq = new RegisterRequest("Market Researcher", email, "password123");
        ResponseEntity<AuthResponse> authRes = restTemplate.postForEntity(
                "/api/auth/register",
                registerReq,
                AuthResponse.class
        );
        assertThat(authRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(authRes.getBody()).isNotNull();
        authToken = authRes.getBody().token();
        ownerId = authRes.getBody().user().id();

        // Create fresh project
        ProjectDraftReq draft = new ProjectDraftReq(
                "Automated Cloud Cost Optimizer",
                "DevOps Leaders",
                "developer_tools"
        );
        ResponseEntity<BusinessProjectDto> createRes = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers(authToken)),
                BusinessProjectDto.class
        );
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(createRes.getBody()).isNotNull();
        projectId = createRes.getBody().id();
    }

    private HttpHeaders headers(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    @Test
    void failedResearchStillCountsAgainstSharedWorkspaceBudget() {
        ResearchRequestDto request = new ResearchRequestDto(null, "verified", "basic", null);
        for (int i = 0; i < 2; i++) {
            assertThatThrownBy(() -> projectService.runResearch(ownerId, projectId, request))
                    .isInstanceOf(ResponseStatusException.class)
                    .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode())
                            .isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
        }
        assertThatThrownBy(() -> projectService.runResearch(ownerId, projectId, request))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(error -> assertThat(((ResponseStatusException) error).getStatusCode())
                        .isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    @DisplayName("POST /api/projects/{id}/research fails clearly without live provider and adds no evidence")
    void liveResearchUnavailableWithoutProvider() {
        ResponseEntity<BusinessProjectDto> before = restTemplate.exchange(
                "/api/projects/" + projectId,
                HttpMethod.GET,
                new HttpEntity<>(headers(authToken)),
                BusinessProjectDto.class
        );
        assertThat(before.getBody()).isNotNull();

        ResponseEntity<String> response = restTemplate.exchange(
                "/api/projects/" + projectId + "/research",
                HttpMethod.POST,
                new HttpEntity<>(new ResearchRequestDto(null, "verified", "basic", null), headers(authToken)),
                String.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody()).contains("no evidence was added");

        ResponseEntity<BusinessProjectDto> after = restTemplate.exchange(
                "/api/projects/" + projectId,
                HttpMethod.GET,
                new HttpEntity<>(headers(authToken)),
                BusinessProjectDto.class
        );
        assertThat(after.getBody()).isNotNull();
        assertThat(after.getBody().sources()).hasSameSizeAs(before.getBody().sources());
        assertThat(after.getBody().claims()).hasSameSizeAs(before.getBody().claims());
        assertThat(after.getBody().evidence()).hasSameSizeAs(before.getBody().evidence());
        assertThat(after.getBody().stage()).isEqualTo(before.getBody().stage());
    }

    @Test
    @DisplayName("POST /api/projects/{id}/research accepts ResearchRequestDto with custom query and provider")
    void testResearchWithCustomRequest() {
        ResearchRequestDto requestDto = new ResearchRequestDto(
                "DevOps cloud budget optimization",
                "simulated",
                "advanced",
                "pricing models"
        );

        ResponseEntity<BusinessProjectDto> response = restTemplate.exchange(
                "/api/projects/" + projectId + "/research",
                HttpMethod.POST,
                new HttpEntity<>(requestDto, headers(authToken)),
                BusinessProjectDto.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        BusinessProjectDto project = response.getBody();
        assertThat(project).isNotNull();
        assertThat(project.sources()).isNotEmpty();
        assertThat(project.evidence()).isNotEmpty();
    }
}
