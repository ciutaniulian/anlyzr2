package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.team.TeamMembership;
import dev.anlyzr.api.team.TeamMembershipRepository;
import dev.anlyzr.api.team.TeamPermission;
import dev.anlyzr.api.team.TeamRole;
import dev.anlyzr.api.team.TeamRoleRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.provider=local",
        "anlyzr.board.worker.enabled=true",
        "anlyzr.board.worker.poll-ms=200",
        "spring.datasource.url=jdbc:h2:mem:mcp-90s-workflow;DB_CLOSE_DELAY=-1;MODE=PostgreSQL"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class McpNinetySecondWorkflowIntegrationTest {

    @Autowired private McpToolRegistry tools;
    @Autowired private ObjectMapper json;
    @Autowired private UserRepository users;
    @Autowired private SubscriptionRepository subscriptions;
    @Autowired private TeamMembershipRepository memberships;
    @Autowired private TeamRoleRepository roles;
    @Autowired private MockMvc mvc;

    @Test
    @DisplayName("anlyzr_create_idea supports custom structured hypotheses, validates bounds, and generates domain-specific fallbacks")
    void createIdeaCustomHypothesesValidationAndDomainSpecificFallbacks() throws Exception {
        User founder = createUser("founder-hyp");

        // 1. Custom caller-provided hypotheses
        JsonNode customArgs = json.readTree("""
                {
                  "name": "KubePulse",
                  "originalIdea": "Real-time eBPF memory leak detector for Kubernetes microservices",
                  "targetCustomer": "Platform Engineering Leads at Series B+ SaaS companies",
                  "businessCategory": "developer_tool",
                  "hypotheses": [
                    {
                      "category": "Problem",
                      "statement": "Platform engineering leads experience >= 2 production OOM incidents per month.",
                      "unresolvedQuestion": "Do >= 7 of 10 interviewed platform leads confirm recurring OOM incidents?",
                      "riskLevel": "critical"
                    },
                    {
                      "category": "Monetization",
                      "statement": "Series B+ platform teams will pay $299/month per cluster for automated root-cause capture.",
                      "unresolvedQuestion": "Will >= 3 of 10 teams commit to a paid 14-day pilot at $299/month?",
                      "riskLevel": "high"
                    }
                  ]
                }
                """);

        JsonNode customResult = extractToolJson(tools.executeTool(founder.getId(), writeSession(founder.getId()), "anlyzr_create_idea", customArgs));
        assertThat(customResult.path("success").asBoolean()).isTrue();
        JsonNode customHyps = customResult.path("decomposedHypotheses");
        assertThat(customHyps).hasSize(2);
        assertThat(customHyps.get(0).path("category").asText()).isEqualTo("problem");
        assertThat(customHyps.get(0).path("statement").asText()).contains("OOM incidents");
        assertThat(customHyps.get(1).path("category").asText()).isEqualTo("monetization");
        assertThat(customHyps.get(1).path("statement").asText()).contains("$299/month");

        // 2. Domain-specific fallback hypotheses when hypotheses omitted
        JsonNode fallbackArgs = json.readTree("""
                {
                  "name": "DentFlow AI",
                  "originalIdea": "Automated insurance pre-authorization verification for multi-chair dental clinics",
                  "targetCustomer": "Dental Practice Managers in North America",
                  "businessCategory": "b2b_saas"
                }
                """);

        JsonNode fallbackResult = extractToolJson(tools.executeTool(founder.getId(), writeSession(founder.getId()), "anlyzr_create_idea", fallbackArgs));
        JsonNode fallbackHyps = fallbackResult.path("decomposedHypotheses");
        assertThat(fallbackHyps).hasSize(4);
        for (JsonNode hyp : fallbackHyps) {
            String statement = hyp.path("statement").asText();
            String question = hyp.path("unresolvedQuestion").asText();
            assertThat(statement).contains("Dental Practice Managers in North America")
                    .contains("Automated insurance pre-authorization verification")
                    .doesNotContain("The proposed approach provides at least a 5x improvement over status-quo alternatives.")
                    .doesNotContain("experience high friction with current solutions and will pay for a streamlined alternative.");
            assertThat(question).contains("Falsification threshold:")
                    .doesNotContain("What is the exact buying trigger?");
        }

        // 3. Bounds validation: invalid category, > 8 hypotheses, > 500 chars statement
        JsonNode invalidCategoryArgs = json.readTree("""
                {
                  "name": "BadCat",
                  "originalIdea": "Test idea",
                  "targetCustomer": "Developers",
                  "hypotheses": [
                    {
                      "category": "UnrecognizedCategoryXyz",
                      "statement": "Valid statement",
                      "unresolvedQuestion": "Valid question?"
                    }
                  ]
                }
                """);
        assertThatThrownBy(() -> tools.executeTool(founder.getId(), writeSession(founder.getId()), "anlyzr_create_idea", invalidCategoryArgs))
                .isInstanceOf(McpInvalidParamsException.class)
                .hasMessageContaining("Invalid hypothesis category");

        String longText = "x".repeat(505);
        JsonNode oversizedStatementArgs = json.readTree(
                "{\"name\":\"Oversized\",\"originalIdea\":\"Test\",\"targetCustomer\":\"Devs\",\"hypotheses\":[{\"category\":\"Problem\",\"statement\":\""
                        + longText + "\",\"unresolvedQuestion\":\"Question?\"}]}");
        assertThatThrownBy(() -> tools.executeTool(founder.getId(), writeSession(founder.getId()), "anlyzr_create_idea", oversizedStatementArgs))
                .isInstanceOf(McpInvalidParamsException.class)
                .hasMessageContaining("500 characters");

        StringBuilder nineHyps = new StringBuilder("[");
        for (int i = 0; i < 9; i++) {
            if (i > 0) nineHyps.append(",");
            nineHyps.append("{\"category\":\"Problem\",\"statement\":\"S").append(i).append("\",\"unresolvedQuestion\":\"Q").append(i).append("?\"}");
        }
        nineHyps.append("]");
        JsonNode tooManyHypsArgs = json.readTree(
                "{\"name\":\"Nine\",\"originalIdea\":\"Test\",\"targetCustomer\":\"Devs\",\"hypotheses\":" + nineHyps + "}");
        assertThatThrownBy(() -> tools.executeTool(founder.getId(), writeSession(founder.getId()), "anlyzr_create_idea", tooManyHypsArgs))
                .isInstanceOf(McpInvalidParamsException.class)
                .hasMessageContaining("maximum 8");
    }

    @Test
    @DisplayName("Full 90-Second Aha Loop: quick_triad validation, get_board_run, launch_smoke_test, public telemetry, and check_experiment_pulse")
    void fullNinetySecondLoopSeparatesSyntheticCritiqueFromObservedSmokeTestEvidence() throws Exception {
        User founder = createUser("founder-90s");
        McpSession session = writeSession(founder.getId());

        // Step 1: Create Idea
        JsonNode created = extractToolJson(tools.executeTool(founder.getId(), session, "anlyzr_create_idea", json.readTree("""
                {
                  "name": "LogShield",
                  "originalIdea": "Automated PII redaction proxy for LLM observability pipelines",
                  "targetCustomer": "CISO & AI Platform Engineers at FinTech companies",
                  "businessCategory": "developer_tool"
                }
                """)));
        String projectId = created.path("projectId").asText();
        assertThat(projectId).isNotBlank();

        // Step 2: Run quick_triad validation with bounded waitSeconds
        JsonNode boardResult = extractToolJson(tools.executeTool(founder.getId(), session, "anlyzr_validate_hypothesis", json.readTree(
                "{\"projectId\":\"" + projectId + "\",\"mode\":\"quick_triad\",\"waitSeconds\":15}")));
        String runId = boardResult.path("runId").asText();
        assertThat(runId).isNotBlank();
        assertThat(boardResult.path("status").asText()).isEqualTo("completed");
        assertThat(boardResult.path("pipelineVersion").asText()).isEqualTo("validation-board-triad-v1");
        assertThat(boardResult.path("mode").asText()).isEqualTo("quick_triad");
        assertThat(boardResult.path("taskCount").asInt()).isEqualTo(3);
        assertThat(boardResult.path("completedTaskCount").asInt()).isEqualTo(3);
        assertThat(boardResult.path("evidenceType").asText()).isEqualTo("synthetic");
        assertThat(boardResult.path("buildUnlocked").asBoolean()).isFalse();
        assertThat(boardResult.path("certaintyNote").asText()).contains("Synthetic AI board critique");
        assertThat(boardResult.path("prosecutorObjections").isArray()).isTrue();
        assertThat(boardResult.path("prosecutorObjections").size()).isGreaterThanOrEqualTo(1);
        assertThat(boardResult.path("topBlindSpots").isArray()).isTrue();
        assertThat(boardResult.path("topBlindSpots").size()).isGreaterThanOrEqualTo(1);
        assertThat(boardResult.path("recommendedFirstExperiment").path("method").asText()).isNotBlank();

        // Step 2b: Inspect run via anlyzr_get_board_run (both by latest and by explicit runId)
        JsonNode latestBoardRun = extractToolJson(tools.executeTool(founder.getId(), readOnlySession(founder.getId()), "anlyzr_get_board_run",
                json.readTree("{\"projectId\":\"" + projectId + "\"}")));
        assertThat(latestBoardRun.path("runId").asText()).isEqualTo(runId);
        assertThat(latestBoardRun.path("pipelineVersion").asText()).isEqualTo("validation-board-triad-v1");
        assertThat(latestBoardRun.path("completedRoles")).hasSize(3);

        JsonNode explicitBoardRun = extractToolJson(tools.executeTool(founder.getId(), readOnlySession(founder.getId()), "anlyzr_get_board_run",
                json.readTree("{\"projectId\":\"" + projectId + "\",\"runId\":\"" + runId + "\"}")));
        assertThat(explicitBoardRun.path("runId").asText()).isEqualTo(runId);

        // Step 3: Check experiment pulse BEFORE smoke test — synthetic evidence alone must NEVER recommend BUILD
        JsonNode initialPulse = extractToolJson(tools.executeTool(founder.getId(), readOnlySession(founder.getId()), "anlyzr_check_experiment_pulse",
                json.readTree("{\"projectId\":\"" + projectId + "\"}")));
        assertThat(initialPulse.path("syntheticEvidenceCount").asInt()).isGreaterThan(0);
        assertThat(initialPulse.path("observedEvidenceCount").asInt()).isZero();
        assertThat(initialPulse.path("buildUnlocked").asBoolean()).isFalse();
        assertThat(initialPulse.path("recommendedVerdict").asText()).isEqualTo("TEST_MORE");

        // Step 4: Launch smoke test (with custom slug, minimumSampleSize=6, successThreshold="25% CTA conversion")
        String customSlug = "logshield-smoke-" + UUID.randomUUID().toString().substring(0, 6);
        JsonNode launched = extractToolJson(tools.executeTool(founder.getId(), session, "anlyzr_launch_smoke_test", json.readTree(
                "{\"projectId\":\"" + projectId + "\","
                        + "\"headline\":\"Redact PII from LLM traces at line speed\","
                        + "\"subheadline\":\"Zero-latency proxy for FinTech AI engineering teams\","
                        + "\"bullets\":[\"Deterministic + NER redaction\",\"SOC2 & PCI-DSS audit logs\"],"
                        + "\"ctaLabel\":\"Request Pilot Proxy\","
                        + "\"minimumSampleSize\":6,"
                        + "\"successThreshold\":\"25% CTA conversion\","
                        + "\"slug\":\"" + customSlug + "\"}")));

        assertThat(launched.path("success").asBoolean()).isTrue();
        assertThat(launched.path("slug").asText()).isEqualTo(customSlug);
        assertThat(launched.path("publicUrl").asText()).isEqualTo("/v/" + customSlug);
        assertThat(launched.path("experimentId").asText()).isNotBlank();
        assertThat(launched.path("hypothesisId").asText()).isNotBlank();
        assertThat(launched.path("minimumSampleSize").asInt()).isEqualTo(6);
        assertThat(launched.path("successThreshold").asText()).isEqualTo("25% CTA conversion");

        // Verify live public endpoint /api/public/v/{slug} serves the published smoke-test page
        mvc.perform(get("/api/public/v/" + customSlug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page.slug").value(customSlug))
                .andExpect(jsonPath("$.page.headline").value("Redact PII from LLM traces at line speed"))
                .andExpect(jsonPath("$.page.cta").value("Request Pilot Proxy"));

        // Step 5: Simulate 3 visitors and 1 conversion (below minimumSampleSize=6) -> must recommend TEST_MORE
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/api/public/v/" + customSlug + "/view")).andExpect(status().isOk());
        }
        mvc.perform(post("/api/public/v/" + customSlug + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"ciso1@fintech.test\",\"name\":\"Alice CISO\",\"action\":\"Request Pilot Proxy\",\"notes\":\"Urgent need\"}"))
                .andExpect(status().isOk());

        JsonNode midPulse = extractToolJson(tools.executeTool(founder.getId(), readOnlySession(founder.getId()), "anlyzr_check_experiment_pulse",
                json.readTree("{\"projectId\":\"" + projectId + "\",\"experimentId\":\"" + launched.path("experimentId").asText() + "\"}")));
        assertThat(midPulse.path("visitors").asInt()).isEqualTo(3);
        assertThat(midPulse.path("ctaSubmissions").asInt()).isEqualTo(1);
        assertThat(midPulse.path("published").asBoolean()).isTrue();
        assertThat(midPulse.path("publicUrl").asText()).isEqualTo("/v/" + customSlug);
        assertThat(midPulse.path("observedEvidenceCount").asInt()).isEqualTo(1);
        assertThat(midPulse.path("syntheticEvidenceCount").asInt()).isGreaterThan(0);
        assertThat(midPulse.path("evaluation").path("sampleSizeMet").asBoolean()).isFalse();
        assertThat(midPulse.path("recommendedVerdict").asText()).isEqualTo("TEST_MORE");
        assertThat(midPulse.path("buildUnlocked").asBoolean()).isFalse();

        // Step 6: Simulate 3 more visitors and 1 more conversion (6 visitors total, 2 conversions = 33.3% >= 25% threshold) -> unlocks BUILD!
        for (int i = 0; i < 3; i++) {
            mvc.perform(post("/api/public/v/" + customSlug + "/view")).andExpect(status().isOk());
        }
        mvc.perform(post("/api/public/v/" + customSlug + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"ciso2@fintech.test\",\"name\":\"Bob VP Eng\",\"action\":\"Request Pilot Proxy\",\"notes\":\"Ready for pilot\"}"))
                .andExpect(status().isOk());

        JsonNode finalPulse = extractToolJson(tools.executeTool(founder.getId(), readOnlySession(founder.getId()), "anlyzr_check_experiment_pulse",
                json.readTree("{\"projectId\":\"" + projectId + "\"}")));
        assertThat(finalPulse.path("visitors").asInt()).isEqualTo(6);
        assertThat(finalPulse.path("ctaSubmissions").asInt()).isEqualTo(2);
        assertThat(finalPulse.path("conversionRate").asText()).isEqualTo("33.3%");
        assertThat(finalPulse.path("observedEvidenceCount").asInt()).isEqualTo(2);
        assertThat(finalPulse.path("evaluation").path("sampleSizeMet").asBoolean()).isTrue();
        assertThat(finalPulse.path("evaluation").path("thresholdMet").asBoolean()).isTrue();
        assertThat(finalPulse.path("recommendedVerdict").asText()).isEqualTo("BUILD");
        assertThat(finalPulse.path("buildUnlocked").asBoolean()).isTrue();
        assertThat(finalPulse.path("updatedCertaintyScore").asInt()).isGreaterThanOrEqualTo(75);
    }

    @Test
    @DisplayName("anlyzr_launch_smoke_test enforces mcp:write scope and PROJECT_WRITE team permission, and pulse recommends PIVOT when sample size met below threshold")
    void launchSmokeTestAuthorizationAndPulsePivotEvaluation() throws Exception {
        User owner = createUser("owner-auth");
        Subscription teamSub = new Subscription();
        teamSub.setUserId(owner.getId());
        teamSub.setTier("team");
        teamSub.setStripeStatus("active");
        teamSub.setCreditsRemaining(2500);
        teamSub.setCreditsTotal(2500);
        subscriptions.saveAndFlush(teamSub);

        User readOnlyMember = createUser("readonly-member");
        TeamRole readOnlyRole = new TeamRole();
        readOnlyRole.setOwnerUserId(owner.getId());
        readOnlyRole.setName("ReadOnlyViewer");
        readOnlyRole.setPermissions(Set.of(TeamPermission.PROJECT_READ));
        readOnlyRole = roles.saveAndFlush(readOnlyRole);

        TeamMembership membership = new TeamMembership();
        membership.setOwnerUserId(owner.getId());
        membership.setMemberUserId(readOnlyMember.getId());
        membership.setRoleKey(readOnlyRole.getId());
        memberships.saveAndFlush(membership);

        JsonNode created = extractToolJson(tools.executeTool(owner.getId(), writeSession(owner.getId()), "anlyzr_create_idea", json.readTree("""
                {
                  "name": "PivotTestApp",
                  "originalIdea": "Automated meeting poem generator for enterprise executives",
                  "targetCustomer": "Fortune 500 CFOs",
                  "businessCategory": "b2b_saas"
                }
                """)));
        String projectId = created.path("projectId").asText();

        JsonNode smokeArgs = json.readTree(
                "{\"projectId\":\"" + projectId + "\",\"headline\":\"Executive Meeting Poems\",\"subheadline\":\"Turn board notes into haikus\",\"ctaLabel\":\"Buy Now\",\"minimumSampleSize\":5,\"successThreshold\":\"20% CTA conversion\"}");

        // 1. Read-only MCP token scope cannot execute anlyzr_launch_smoke_test
        Map<String, Object> readScopeError = tools.executeTool(owner.getId(), readOnlySession(owner.getId()), "anlyzr_launch_smoke_test", smokeArgs);
        assertThat(readScopeError.get("isError")).isEqualTo(true);

        // 2. Team member with only PROJECT_READ (missing PROJECT_WRITE) is rejected with 403 FORBIDDEN
        assertThatThrownBy(() -> tools.executeTool(readOnlyMember.getId(), writeSession(readOnlyMember.getId()), "anlyzr_launch_smoke_test", smokeArgs))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode().value()).isEqualTo(403));

        // 3. Owner launches smoke test, receives 5 page views and 0 conversions -> pulse recommends PIVOT
        JsonNode launched = extractToolJson(tools.executeTool(owner.getId(), writeSession(owner.getId()), "anlyzr_launch_smoke_test", smokeArgs));
        String slug = launched.path("slug").asText();
        for (int i = 0; i < 5; i++) {
            mvc.perform(post("/api/public/v/" + slug + "/view")).andExpect(status().isOk());
        }

        JsonNode pulse = extractToolJson(tools.executeTool(readOnlyMember.getId(), readOnlySession(readOnlyMember.getId()), "anlyzr_check_experiment_pulse",
                json.readTree("{\"projectId\":\"" + projectId + "\"}")));
        assertThat(pulse.path("visitors").asInt()).isEqualTo(5);
        assertThat(pulse.path("ctaSubmissions").asInt()).isZero();
        assertThat(pulse.path("evaluation").path("sampleSizeMet").asBoolean()).isTrue();
        assertThat(pulse.path("evaluation").path("thresholdMet").asBoolean()).isFalse();
        assertThat(pulse.path("recommendedVerdict").asText()).isEqualTo("PIVOT");
        assertThat(pulse.path("buildUnlocked").asBoolean()).isFalse();
    }

    private User createUser(String prefix) {
        User u = new User();
        u.setName(prefix);
        u.setEmail(prefix + "." + UUID.randomUUID() + "@example.test");
        u.setPassword("unused-password-hash");
        u.setRole("founder");
        return users.saveAndFlush(u);
    }

    private McpSession writeSession(String userId) {
        return new McpSession("ses-w-" + UUID.randomUUID(), userId, new SseEmitter(), Set.of("mcp:read", "mcp:write"), "tok-w");
    }

    private McpSession readOnlySession(String userId) {
        return new McpSession("ses-r-" + UUID.randomUUID(), userId, new SseEmitter(), Set.of("mcp:read"), "tok-r");
    }

    @SuppressWarnings("unchecked")
    private JsonNode extractToolJson(Map<String, Object> toolResult) throws Exception {
        assertThat(toolResult).doesNotContainEntry("isError", true);
        List<Map<String, Object>> content = (List<Map<String, Object>>) toolResult.get("content");
        String text = content.get(0).get("text").toString();
        return json.readTree(text);
    }
}
