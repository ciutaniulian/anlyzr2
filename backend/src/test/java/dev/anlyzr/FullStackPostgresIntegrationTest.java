package dev.anlyzr;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.annotation.DirtiesContext;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class FullStackPostgresIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("anlyzr")
            .withUsername("anlyzr")
            .withPassword("anlyzr");

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.jpa.database-platform", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("spring.flyway.enabled", () -> true);
    }

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    @DisplayName("Genuine PostgreSQL E2E: User registration, JWT creation, Project persistence, and raw SQL verification")
    void testFrontendToBackendToPostgresFullStackPersistence() {
        long timestamp = System.currentTimeMillis();
        String email = "e2e.founder." + timestamp + "@anlyzr.dev";

        // 1. Register User (matches frontend httpAuthService.register)
        RegisterRequest registerReq = new RegisterRequest("E2E Founder", email, "SecurePass123!");
        ResponseEntity<AuthResponse> authRes = restTemplate.postForEntity("/api/auth/register", registerReq, AuthResponse.class);
        assertThat(authRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(authRes.getBody()).isNotNull();

        String token = authRes.getBody().token();
        String userId = authRes.getBody().user().id();
        assertThat(token).isNotBlank();

        // Verify user in PostgreSQL via direct JDBC
        Integer userCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
        assertThat(userCount).isEqualTo(1);

        // 2. Create Project (matches frontend httpProjectService.createProject)
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);

        String idea = "Drone automated solar inspection " + timestamp;
        String customer = "Solar farm operators";
        ProjectDraftReq draft = new ProjectDraftReq(idea, customer, "b2b_saas");

        ResponseEntity<BusinessProjectDto> createRes = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers),
                BusinessProjectDto.class
        );
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(createRes.getBody()).isNotNull();
        String projectId = createRes.getBody().id();

        // 3. Direct JPA & Raw PostgreSQL SQL verification
        Optional<Project> dbProject = projectRepository.findById(projectId);
        assertThat(dbProject).isPresent();
        assertThat(dbProject.get().getOriginalIdea()).isEqualTo(idea);
        assertThat(dbProject.get().getTargetCustomer()).isEqualTo(customer);
        assertThat(dbProject.get().getUserId()).isEqualTo(userId);

        String sqlIdea = jdbcTemplate.queryForObject(
                "SELECT original_idea FROM projects WHERE id = ?", String.class, projectId);
        assertThat(sqlIdea).isEqualTo(idea);
    }
}
