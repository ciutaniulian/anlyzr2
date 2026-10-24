package dev.anlyzr.api.auth;

import dev.anlyzr.api.auth.AuthController.AuthResponse;
import dev.anlyzr.api.auth.AuthController.LoginRequest;
import dev.anlyzr.api.auth.AuthController.RegisterRequest;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.UUID;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class OperationalAuditIntegrationTest {

    @Autowired TestRestTemplate http;
    @Autowired JdbcTemplate jdbc;
    @Autowired dev.anlyzr.domain.landingpage.LandingPageRepository pages;

    @BeforeEach
    void supportUnauthorizedResponses() {
        http.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
    }

    @Test
    void registrationAndAuthenticationWriteMinimalStructuredEvents() {
        String email = "audit." + UUID.randomUUID() + "@example.test";
        var registered = http.postForEntity("/api/auth/register",
                new RegisterRequest("Audit User", email, "secret1234"), AuthResponse.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String userId = registered.getBody().user().id();

        var rejected = http.postForEntity("/api/auth/login",
                new LoginRequest(email, "incorrect"), String.class);
        assertThat(rejected.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        var accepted = http.postForEntity("/api/auth/login",
                new LoginRequest(email, "secret1234"), AuthResponse.class);
        assertThat(accepted.getStatusCode()).isEqualTo(HttpStatus.OK);

        var actions = jdbc.queryForList(
                "SELECT action FROM audit_events WHERE user_id = ? ORDER BY created_at, id", String.class, userId);
        assertThat(actions).contains("AUTH_REGISTERED", "AUTH_LOGIN_FAILED", "AUTH_LOGIN_SUCCEEDED");
        var leaks = jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_events WHERE user_id = ? AND (action LIKE ? OR resource_id LIKE ?)",
                Integer.class, userId, "%" + email + "%", "%" + email + "%");
        assertThat(leaks).isZero();
    }

    @Test
    void landingPatchCannotMoveAnotherOwnersPageIntoTheCallersProject() {
        var owners = new java.util.ArrayList<TestRestTemplate>();
        var projectIds = new java.util.ArrayList<String>();
        for (int index = 0; index < 2; index++) {
            var registered = http.postForEntity("/api/auth/register", new RegisterRequest(
                    "Landing Owner", "landing.owner." + UUID.randomUUID() + "@example.test", "secret1234"), AuthResponse.class);
            var owner = new TestRestTemplate();
            owner.getRestTemplate().setUriTemplateHandler(http.getRestTemplate().getUriTemplateHandler());
            owner.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
            owner.getRestTemplate().getInterceptors().add((request, body, execution) -> {
                request.getHeaders().setBearerAuth(registered.getBody().token());
                return execution.execute(request, body);
            });
            var project = owner.postForEntity("/api/projects", Map.of("idea", "Private landing " + index,
                    "targetCustomer", "Operators", "categoryHint", "b2b_saas"), JsonNode.class);
            projectIds.add(project.getBody().path("id").asText());
            jdbc.update("UPDATE subscriptions SET tier = 'builder' WHERE user_id = ?", registered.getBody().user().id());
            owners.add(owner);
        }
        String pageId = UUID.randomUUID().toString();
        assertThat(owners.get(0).exchange("/api/projects/" + projectIds.get(0) + "/landing-pages/" + pageId,
                HttpMethod.PATCH, new HttpEntity<>(Map.of("headline", "Original owner content")), JsonNode.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(owners.get(1).exchange("/api/projects/" + projectIds.get(1) + "/landing-pages/" + pageId,
                HttpMethod.PATCH, new HttpEntity<>(Map.of("headline", "Attempted replacement")), String.class)
                .getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(jdbc.queryForMap("SELECT project_id, headline FROM landing_pages WHERE id = ?", pageId))
                .containsEntry("project_id", projectIds.get(0)).containsEntry("headline", "Original owner content");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND action LIKE 'LANDING_PAGE_%'",
                Integer.class, projectIds.get(1))).isZero();
        var collidingPage = new dev.anlyzr.domain.landingpage.LandingPage();
        collidingPage.setId(pageId);
        collidingPage.setProjectId(projectIds.get(1));
        collidingPage.setHeadline("Attempted race replacement");
        collidingPage.setHypothesis("Another hypothesis");
        collidingPage.setAudience("Another audience");
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> pages.saveAndFlush(collidingPage))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThat(jdbc.queryForMap("SELECT project_id, headline FROM landing_pages WHERE id = ?", pageId))
                .containsEntry("project_id", projectIds.get(0)).containsEntry("headline", "Original owner content");
    }

    @Test
    void landingContentPersistsAndPublicationWritesOnlyBoundedAuditEvents() {
        var registered = http.postForEntity("/api/auth/register",
                new RegisterRequest("Landing Audit", "landing." + UUID.randomUUID() + "@example.test", "secret1234"),
                AuthResponse.class);
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String userId = registered.getBody().user().id();
        var owner = new TestRestTemplate();
        owner.getRestTemplate().setUriTemplateHandler(http.getRestTemplate().getUriTemplateHandler());
        owner.getRestTemplate().setRequestFactory(new JdkClientHttpRequestFactory());
        owner.getRestTemplate().getInterceptors().add((request, body, execution) -> {
            request.getHeaders().setBearerAuth(registered.getBody().token());
            return execution.execute(request, body);
        });
        var created = owner.postForEntity("/api/projects",
                Map.of("idea", "Private landing audit idea", "targetCustomer", "Operators", "categoryHint", "b2b_saas"),
                JsonNode.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String projectId = created.getBody().path("id").asText();
        jdbc.update("UPDATE subscriptions SET tier = 'builder' WHERE user_id = ?", userId);
        String pageId = UUID.randomUUID().toString();
        String endpoint = "/api/projects/" + projectId + "/landing-pages/" + pageId;
        assertThat(owner.exchange(endpoint, HttpMethod.PATCH,
                new HttpEntity<>(Map.of("headline", "PRIVATE_LANDING_HEADLINE", "valuePropBullets", List.of("old bullet"))),
                JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);

        var updated = owner.exchange(endpoint, HttpMethod.PATCH, new HttpEntity<>(Map.of(
                "valuePropBullets", List.of("PRIVATE_BULLET"), "trustElements", List.of("PRIVATE_TRUST"),
                "trustDisclaimerText", "PRIVATE_DISCLAIMER", "successCriteria", "PRIVATE_CRITERIA",
                "state", "published", "publishedAt", "2000-01-01T00:00:00Z", "visitorCount", 900)), JsonNode.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody().path("landingPages").path(0).path("valuePropBullets").path(0).asText())
                .isEqualTo("PRIVATE_BULLET");
        assertThat(jdbc.queryForList("SELECT bullet FROM landing_page_value_prop_bullets WHERE page_id = ?", String.class, pageId))
                .containsExactly("PRIVATE_BULLET");
        assertThat(jdbc.queryForList("SELECT trust_element FROM landing_page_trust_elements WHERE page_id = ?", String.class, pageId))
                .containsExactly("PRIVATE_TRUST");
        assertThat(jdbc.queryForMap("SELECT trust_disclaimer_text, success_criteria, state, visitor_count, published_at FROM landing_pages WHERE id = ?", pageId))
                .containsEntry("trust_disclaimer_text", "PRIVATE_DISCLAIMER").containsEntry("success_criteria", "PRIVATE_CRITERIA")
                .containsEntry("state", "draft").containsEntry("visitor_count", 0).containsEntry("published_at", null);
        assertThat(owner.exchange(endpoint, HttpMethod.PATCH,
                new HttpEntity<>(Map.of("valuePropBullets", List.of(), "trustElements", List.of())), JsonNode.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jdbc.queryForList("SELECT bullet FROM landing_page_value_prop_bullets WHERE page_id = ?", String.class, pageId)).isEmpty();
        assertThat(jdbc.queryForList("SELECT trust_element FROM landing_page_trust_elements WHERE page_id = ?", String.class, pageId)).isEmpty();
        assertThat(jdbc.queryForObject("SELECT trust_disclaimer_text FROM landing_pages WHERE id = ?", String.class, pageId))
                .isEqualTo("PRIVATE_DISCLAIMER");

        jdbc.update("UPDATE subscriptions SET tier = 'free' WHERE user_id = ?", userId);
        assertThat(owner.postForEntity(endpoint + "/publish", null, String.class).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND action = 'LANDING_PAGE_PUBLISHED'", Integer.class, projectId)).isZero();
        jdbc.update("UPDATE subscriptions SET tier = 'builder' WHERE user_id = ?", userId);
        assertThat(owner.postForEntity(endpoint + "/publish", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jdbc.queryForObject("SELECT state FROM landing_pages WHERE id = ?", String.class, pageId)).isEqualTo("published");
        assertThat(owner.postForEntity(endpoint + "/unpublish", null, JsonNode.class).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(jdbc.queryForObject("SELECT state FROM landing_pages WHERE id = ?", String.class, pageId)).isEqualTo("draft");

        var events = jdbc.queryForList("SELECT user_id, project_id, action, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ? AND action LIKE 'LANDING_PAGE_%'", projectId);
        assertThat(events).hasSize(5).allSatisfy(event -> {
            assertThat(event).containsEntry("user_id", userId).containsEntry("project_id", projectId)
                    .containsEntry("resource_type", "PROJECT").containsEntry("resource_id", projectId)
                    .containsEntry("outcome", "SUCCEEDED");
            assertThat(event.toString()).doesNotContain("PRIVATE_", pageId, registered.getBody().token());
        });
        assertThat(events.stream().map(event -> event.get("action")).toList()).containsExactlyInAnyOrder(
                "LANDING_PAGE_CREATED", "LANDING_PAGE_UPDATED", "LANDING_PAGE_UPDATED", "LANDING_PAGE_PUBLISHED", "LANDING_PAGE_UNPUBLISHED");
    }
}
