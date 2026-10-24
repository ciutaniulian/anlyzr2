package dev.anlyzr;

import dev.anlyzr.api.auth.AuthController.*;
import dev.anlyzr.api.project.ProjectDtos.*;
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
import org.springframework.test.context.TestPropertySource;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:anlyzrpostgres;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH",
        "spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect",
        "spring.flyway.enabled=true",
        "anlyzr.board.worker.enabled=false"
})
class PostgresCompatibilityTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @BeforeEach
    void setUp() {
        restTemplate.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    @DisplayName("PostgreSQL Mode: Schema Flyway migration, User persistence & BCrypt hashing")
    void testPostgresSchemaAndUserAuth() {
        String email = "postgres.user." + System.currentTimeMillis() + "@anlyzr.dev";
        RegisterRequest req = new RegisterRequest("Postgres Founder", email, "secret123");

        ResponseEntity<AuthResponse> res = restTemplate.postForEntity("/api/auth/register", req, AuthResponse.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(res.getBody()).isNotNull();

        // Verify database persistence & password hashing
        Optional<User> dbUser = userRepository.findByEmail(email);
        assertThat(dbUser).isPresent();
        assertThat(dbUser.get().getPassword()).isNotEqualTo("secret123"); // Hashed with BCrypt
        assertThat(dbUser.get().getPassword()).startsWith("$2a$");
    }

    @Test
    @DisplayName("PostgreSQL Mode: Full E2E Project CRUD and persistence across DB queries")
    void testPostgresProjectCrud() {
        String email = "postgres.crud." + System.currentTimeMillis() + "@anlyzr.dev";
        RegisterRequest req = new RegisterRequest("Postgres Founder 2", email, "secret123");
        ResponseEntity<AuthResponse> authRes = restTemplate.postForEntity("/api/auth/register", req, AuthResponse.class);
        String token = authRes.getBody().token();

        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);

        // Create Project
        ProjectDraftReq draft = new ProjectDraftReq("PostgreSQL SaaS Engine", "Enterprise CTOs", "b2b_saas");
        ResponseEntity<BusinessProjectDto> createRes = restTemplate.exchange(
                "/api/projects",
                HttpMethod.POST,
                new HttpEntity<>(draft, headers),
                BusinessProjectDto.class
        );
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String projId = createRes.getBody().id();

        // Read Project
        ResponseEntity<BusinessProjectDto> getRes = restTemplate.exchange(
                "/api/projects/" + projId,
                HttpMethod.GET,
                new HttpEntity<>(headers),
                BusinessProjectDto.class
        );
        assertThat(getRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(getRes.getBody().name()).contains("PostgreSQL SaaS Engine");

        // Verify Direct JPA Entity lookup
        Optional<Project> dbProj = projectRepository.findById(projId);
        assertThat(dbProj).isPresent();
        assertThat(dbProj.get().getOriginalIdea()).isEqualTo("PostgreSQL SaaS Engine");
    }
}
