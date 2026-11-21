package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.auth.PasswordResetTokenService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Calendar;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class ReportShareIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired SourceRepository sources;
    @Autowired EvidenceRepository evidence;
    @Autowired LandingPageRepository pages;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired TeamMembershipRepository memberships;
    @Autowired TeamAccessService access;

    @Test
    void ownerSnapshotIsPublicImmutableAllowlistedAndExpiresOrRevokesWithoutWorkspaceAccess() throws Exception {
        User owner = user();
        User member = user();
        Subscription plan = new Subscription();
        plan.setUserId(owner.getId());
        plan.setTier("team");
        subscriptions.saveAndFlush(plan);
        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(member.getId());
        memberships.saveAndFlush(membership);
        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Published memo");
        project.setOriginalIdea("The idea the owner chose to share");
        project.setTargetCustomer("Operators");
        project.setWebsite("https://private.example.test/internal");
        project.setSubjectDescription("PRIVATE_DESCRIPTION");
        project.setStrongestSupport("PRIVATE_DECISION_NOTES");
        projects.saveAndFlush(project);
        Source source = new Source();
        source.setProjectId(project.getId());
        source.setTitle("PRIVATE_SOURCE_TITLE");
        source.setType("manual");
        source.setNote("PRIVATE_SOURCE_NOTE");
        source.setUrl("javascript:PRIVATE_SOURCE_URL");
        sources.saveAndFlush(source);
        Evidence proof = new Evidence();
        proof.setProjectId(project.getId());
        proof.setSourceId(source.getId());
        proof.setSummary("Evidence chosen for this memo");
        proof.setDimension("demand");
        evidence.saveAndFlush(proof);
        LandingPage page = new LandingPage();
        page.setProjectId(project.getId());
        page.setHypothesis("PRIVATE_HYPOTHESIS");
        page.setAudience("PRIVATE_AUDIENCE");
        page.setSlug("private-" + UUID.randomUUID());
        page.setHeadline("Shared headline");
        page.setSubheadline("PRIVATE_LANDING_COPY");
        pages.saveAndFlush(page);
        String endpoint = "/api/projects/" + project.getId() + "/report-share";
        assertThat(access.canAccessProject(member.getId(), project.getId())).isTrue();
        mvc.perform(post(endpoint)).andExpect(status().isUnauthorized());
        mvc.perform(post(endpoint).with(as(member))).andExpect(status().isNotFound());
        mvc.perform(delete(endpoint).with(as(member))).andExpect(status().isNotFound());

        JsonNode created = json.readTree(mvc.perform(post(endpoint).with(as(owner)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        String token = created.path("token").asText();
        assertThat(jdbc.queryForList("SELECT user_id, resource_type, resource_id, outcome FROM audit_events WHERE project_id = ? AND action = 'REPORT_SHARED'", project.getId()))
                .singleElement().satisfies(event -> {
                    assertThat(event.get("user_id")).isEqualTo(owner.getId());
                    assertThat(event.get("resource_type")).isEqualTo("PROJECT");
                    assertThat(event.get("resource_id")).isEqualTo(project.getId());
                    assertThat(event.get("outcome")).isEqualTo("SUCCEEDED");
                    assertThat(event.toString()).doesNotContain(token, "Published memo");
                });
        assertThat(token).matches("[A-Za-z0-9_-]{43}");
        assertThat(Duration.between(Instant.now(), Instant.parse(created.path("expiresAt").asText())).toDays()).isBetween(6L, 7L);
        assertThat(jdbc.queryForObject("SELECT token_hash FROM report_shares WHERE project_id = ?", String.class, project.getId()))
                .isEqualTo(PasswordResetTokenService.hashToken(token)).isNotEqualTo(token);
        Instant utcExpiry = jdbc.queryForObject("SELECT expires_at FROM report_shares WHERE project_id = ?",
                (row, index) -> row.getTimestamp(1, Calendar.getInstance(TimeZone.getTimeZone("UTC"))).toInstant(), project.getId());
        Instant localExpiry = jdbc.queryForObject("SELECT expires_at FROM report_shares WHERE project_id = ?",
                (row, index) -> row.getTimestamp(1, Calendar.getInstance(TimeZone.getTimeZone("Europe/Bucharest"))).toInstant(), project.getId());
        assertThat(utcExpiry).isEqualTo(localExpiry);
        String publicEndpoint = "/api/public/reports/" + token;
        String body = mvc.perform(get(publicEndpoint)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andReturn().getResponse().getContentAsString();
        JsonNode report = json.readTree(body);
        assertThat(keys(report)).containsExactlyInAnyOrder("expiresAt", "project");
        JsonNode snapshot = report.path("project");
        assertThat(keys(snapshot)).isSubsetOf("id", "name", "originalIdea", "targetCustomer", "confidence",
                "decision", "recommendedDecision", "userDecision", "updatedAt", "decisionProvenance", "validationRoute",
                "evidence", "landingPages", "replyInsights", "autonomousRuns", "experiments");
        assertThat(keys(snapshot)).contains("id", "name", "evidence", "landingPages", "replyInsights", "autonomousRuns", "experiments");
        assertThat(keys(snapshot.path("evidence").get(0))).containsExactlyInAnyOrder("id", "summary", "status", "dimension", "capturedAt", "kind", "provenance");
        assertThat(keys(snapshot.path("landingPages").get(0))).containsExactlyInAnyOrder("id", "headline", "visitorCount", "signupCount");
        assertThat(keys(snapshot.path("decisionProvenance"))).isSubsetOf("verdictReason");
        assertThat(body).doesNotContain("PRIVATE_", "private.example", page.getSlug(), owner.getId(), owner.getEmail(), "sourceUrl", "workspaceOwnerId");

        project.setName("New private edit");
        projects.saveAndFlush(project);
        mvc.perform(get(publicEndpoint)).andExpect(jsonPath("$.project.name").value("Published memo"));
        mvc.perform(get("/api/public/reports/invalid")).andExpect(status().isNotFound());
        mvc.perform(get("/api/public/reports/" + "x".repeat(43))).andExpect(status().isNotFound());
        jdbc.update("UPDATE report_shares SET expires_at = ? WHERE project_id = ?", Timestamp.from(Instant.now().minusSeconds(1)), project.getId());
        mvc.perform(get(publicEndpoint)).andExpect(status().isNotFound());

        JsonNode second = json.readTree(mvc.perform(post(endpoint).with(as(owner))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        mvc.perform(delete(endpoint).with(as(owner))).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ? AND user_id = ? AND action = 'REPORT_SHARES_REVOKED' AND outcome = 'SUCCEEDED'",
                Integer.class, project.getId(), owner.getId())).isEqualTo(1);
        mvc.perform(get("/api/public/reports/" + second.path("token").asText())).andExpect(status().isNotFound());
        JsonNode third = json.readTree(mvc.perform(post(endpoint).with(as(owner))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        projects.delete(project);
        projects.flush();
        mvc.perform(get("/api/public/reports/" + third.path("token").asText())).andExpect(status().isNotFound());
    }

    private User user() {
        User user = new User();
        user.setName("Private owner");
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("test-password");
        return users.saveAndFlush(user);
    }

    private RequestPostProcessor as(User user) {
        return authentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(user.getId(), user.getEmail(), "user"), null, List.of()));
    }

    private Set<String> keys(JsonNode node) {
        Set<String> keys = new HashSet<>();
        node.fieldNames().forEachRemaining(keys::add);
        return keys;
    }
}
