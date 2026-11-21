package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.subscription.Subscription;
import dev.anlyzr.domain.subscription.SubscriptionRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.research.TavilyProperties;
import dev.anlyzr.research.TavilySearchClient;
import dev.anlyzr.research.TavilySearchDto;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "anlyzr.research.rate-limit.max-requests=1000",
        "ANLYZR_RESEARCH_RATE_LIMIT_PER_WORKSPACE=1000",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:prospect-endpoints;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL}"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class ProspectEndpointsIntegrationTest {

    @TestConfiguration
    static class StubTavilyConfig {
        @Bean
        @Primary
        StubTavilySearchClient stubTavilySearchClient(ObjectMapper objectMapper) {
            return new StubTavilySearchClient(objectMapper);
        }
    }

    static class StubTavilySearchClient extends TavilySearchClient {
        final AtomicBoolean configured = new AtomicBoolean(false);
        final AtomicInteger searchCalls = new AtomicInteger(0);
        final AtomicReference<Optional<TavilySearchDto.SearchResponse>> nextResponse =
                new AtomicReference<>(Optional.empty());

        StubTavilySearchClient(ObjectMapper objectMapper) {
            super(new TavilyProperties(), objectMapper);
        }

        @Override
        public boolean isConfigured() {
            return configured.get();
        }

        @Override
        public Optional<TavilySearchDto.SearchResponse> search(String query, String depth, String overrideApiKey) {
            searchCalls.incrementAndGet();
            return nextResponse.get();
        }
    }

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ProspectRepository prospects;
    @Autowired SubscriptionRepository subscriptions;
    @Autowired ProjectService projectService;
    @Autowired ProjectOutreachService projectOutreachService;
    @Autowired StubTavilySearchClient tavilySearchClient;

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void createProspect_validatesAndReturnsUpdatedProject() throws Exception {
        Fixture own = fixture();
        String response = mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Jane Doe",
                                "company", "Acme Cloud",
                                "role", "VP Engineering",
                                "email", "Jane@Acme.io"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(own.project().getId()))
                .andExpect(jsonPath("$.prospects[0].company").value("Acme Cloud"))
                .andExpect(jsonPath("$.prospects[0].suggestedBuyer").value("Jane Doe (VP Engineering)"))
                .andExpect(jsonPath("$.prospects[0].recipientEmail").value("jane@acme.io"))
                .andExpect(jsonPath("$.prospects[0].state").value("discovered"))
                .andExpect(jsonPath("$.prospects[0].verificationState").value("needs_review"))
                .andReturn().getResponse().getContentAsString();

        JsonNode root = json.readTree(response);
        assertThat(root.get("prospects")).hasSize(1);
    }

    @Test
    void createProspect_allowsOmittedEmailAndRejectsInvalidInputOrForeignAccess() throws Exception {
        Fixture own = fixture();
        Fixture foreign = fixture();

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Alex Smith",
                                "company", "Beta Labs",
                                "role", "CTO"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.prospects[0].recipientEmail").doesNotExist());

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", " ",
                                "company", "Beta Labs",
                                "role", "CTO"
                        ))))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Alex",
                                "company", "Beta Labs",
                                "role", "CTO",
                                "email", "not-an-email"
                        ))))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/projects/" + foreign.project().getId() + "/prospects")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "name", "Alex",
                                "company", "Beta Labs",
                                "role", "CTO"
                        ))))
                .andExpect(status().isNotFound());
    }

    @Test
    void discoverProspects_returns4xxWhenSearchUnconfiguredOrUnavailableWithoutInventingMocks() throws Exception {
        Fixture own = fixture();
        tavilySearchClient.configured.set(false);
        tavilySearchClient.nextResponse.set(Optional.empty());

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects/discover")
                        .header("Authorization", bearer(own)))
                .andExpect(status().is4xxClientError())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("TAVILY_API_KEY")));

        assertThat(prospects.findByProjectIdOrderByCreatedAtDesc(own.project().getId())).isEmpty();

        tavilySearchClient.configured.set(true);
        tavilySearchClient.nextResponse.set(Optional.empty());

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects/discover")
                        .header("Authorization", bearer(own)))
                .andExpect(status().is4xxClientError());

        assertThat(prospects.findByProjectIdOrderByCreatedAtDesc(own.project().getId())).isEmpty();
    }

    @Test
    void discoverProspects_savesUpToFiveRealProspectsWithoutFabricatingEmails() throws Exception {
        Fixture own = fixture();
        tavilySearchClient.configured.set(true);
        tavilySearchClient.nextResponse.set(Optional.of(
                new TavilySearchDto.SearchResponse(
                        "Summary",
                        "query",
                        0.4,
                        List.of(
                                new TavilySearchDto.SearchResultItem("Invalid Entry", "ftp://bad-url", "skip", 0.9, null),
                                new TavilySearchDto.SearchResultItem("AlphaOps - Cloud Infra", "https://alphaops.example.com", "AlphaOps automates deployment", 0.91, null),
                                new TavilySearchDto.SearchResultItem("BravoData | Data Mesh", "https://bravodata.example.com/about", "BravoData builds pipelines", 0.88, null),
                                new TavilySearchDto.SearchResultItem("CharlieSec", "https://charliesec.example.com", "CharlieSec security platform", 0.85, null),
                                new TavilySearchDto.SearchResultItem("DeltaFlow : DevTools", "https://deltaflow.example.com", "DeltaFlow CI/CD", 0.82, null),
                                new TavilySearchDto.SearchResultItem("EchoScale", "https://echoscale.example.com", "EchoScale observability", 0.79, null),
                                new TavilySearchDto.SearchResultItem("FoxtrotAI", "https://foxtrotai.example.com", "Sixth result should be capped", 0.75, null)
                        )
                )
        ));

        mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects/discover")
                        .header("Authorization", bearer(own)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(own.project().getId()));

        List<Prospect> saved = prospects.findByProjectIdOrderByCreatedAtDesc(own.project().getId());
        assertThat(saved).hasSize(5);
        assertThat(saved).allSatisfy(p -> {
            assertThat(p.getRecipientEmail()).isNull();
            assertThat(p.getWebsite()).startsWith("https://");
            assertThat(p.getSuggestedBuyer()).isEqualTo("VP Engineering");
            assertThat(p.getState()).isEqualTo("discovered");
            assertThat(p.getVerificationState()).isEqualTo("needs_review");
        });
        assertThat(saved).extracting(Prospect::getCompany)
                .containsExactlyInAnyOrder("AlphaOps", "BravoData", "CharlieSec", "DeltaFlow", "EchoScale");
    }

    @Test
    void createCampaign_derivesIcpDefaultsAndRejectsForeignAccess() throws Exception {
        Fixture own = fixture();
        Fixture foreign = fixture();

        String response = mvc.perform(post("/api/projects/" + own.project().getId() + "/campaigns")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.campaigns[0].name").value("Prospect Test Project · Initial Outreach"))
                .andExpect(jsonPath("$.campaigns[0].status").value("draft"))
                .andExpect(jsonPath("$.campaigns[0].target").value("B2B SaaS engineering teams"))
                .andReturn().getResponse().getContentAsString();

        JsonNode root = json.readTree(response);
        assertThat(root.get("campaigns")).hasSize(1);

        mvc.perform(post("/api/projects/" + foreign.project().getId() + "/campaigns")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void draftOutreachMessage_fallsBackDeterministicallyWithoutGenericStrings() throws Exception {
        Fixture own = fixture();
        Prospect prospect = new Prospect();
        prospect.setProjectId(own.project().getId());
        prospect.setCompany("Acme Cloud");
        prospect.setSuggestedBuyer("Jane Doe (VP Engineering)");
        prospect.setIndustry("Finance Operations");
        prospect.setReasonForFit("Scaling CI/CD release verification");
        prospect.setVerificationState("needs_review");
        prospect = prospects.saveAndFlush(prospect);

        String response = mvc.perform(post("/api/projects/" + own.project().getId() + "/prospects/" + prospect.getId() + "/draft-message")
                        .header("Authorization", bearer(own))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("tone", "consultative"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subject").isNotEmpty())
                .andExpect(jsonPath("$.body").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        JsonNode root = json.readTree(response);
        String subject = root.get("subject").asText();
        String body = root.get("body").asText();
        assertThat(subject).doesNotContainIgnoringCase("Finance Operations")
                .doesNotContainIgnoringCase("undefined")
                .doesNotContainIgnoringCase("Target audience");
        assertThat(body).doesNotContainIgnoringCase("Finance Operations")
                .doesNotContainIgnoringCase("undefined")
                .doesNotContainIgnoringCase("Target audience");
        assertThat(body).contains("10-minute");
        assertThat(body.trim().split("\\s+").length).isLessThanOrEqualTo(120);
    }

    @Test
    void discoverProspectsAndDraftMessage_enforceCreditsAndWorkspaceRateLimits() throws Exception {
        Fixture zeroCredit = fixture();
        Subscription sub = new Subscription();
        sub.setUserId(zeroCredit.user().getId());
        sub.setTier("free");
        sub.setCreditsRemaining(0);
        sub.setCreditsTotal(25);
        subscriptions.saveAndFlush(sub);

        Prospect p = new Prospect();
        p.setProjectId(zeroCredit.project().getId());
        p.setCompany("ZeroCredit Co");
        p.setSuggestedBuyer("CTO");
        p.setVerificationState("needs_review");
        p = prospects.saveAndFlush(p);

        tavilySearchClient.configured.set(true);
        int callsBefore = tavilySearchClient.searchCalls.get();

        mvc.perform(post("/api/projects/" + zeroCredit.project().getId() + "/prospects/discover")
                        .header("Authorization", bearer(zeroCredit)))
                .andExpect(status().isPaymentRequired());

        assertThat(tavilySearchClient.searchCalls.get()).isEqualTo(callsBefore);

        mvc.perform(post("/api/projects/" + zeroCredit.project().getId() + "/prospects/" + p.getId() + "/draft-message")
                        .header("Authorization", bearer(zeroCredit))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isPaymentRequired());

        Fixture throttled = fixture();
        Prospect p2 = new Prospect();
        p2.setProjectId(throttled.project().getId());
        p2.setCompany("RateLimited Co");
        p2.setSuggestedBuyer("VP Engineering");
        p2.setVerificationState("needs_review");
        p2 = prospects.saveAndFlush(p2);

        tavilySearchClient.nextResponse.set(Optional.of(
                new TavilySearchDto.SearchResponse("Summary", "query", 0.4,
                        List.of(new TavilySearchDto.SearchResultItem("AlphaOps", "https://alphaops.example.com", "Desc", 0.9, null)))));

        ReflectionTestUtils.setField(projectService, "maxResearchPerWorkspace", 1);
        ReflectionTestUtils.setField(projectOutreachService, "maxResearchPerWorkspace", 1);
        try {
            mvc.perform(post("/api/projects/" + throttled.project().getId() + "/prospects/discover")
                            .header("Authorization", bearer(throttled)))
                    .andExpect(status().isOk());

            mvc.perform(post("/api/projects/" + throttled.project().getId() + "/prospects/" + p2.getId() + "/draft-message")
                            .header("Authorization", bearer(throttled))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isTooManyRequests())
                    .andExpect(header().exists("Retry-After"));
        } finally {
            ReflectionTestUtils.setField(projectService, "maxResearchPerWorkspace", 1000);
            ReflectionTestUtils.setField(projectOutreachService, "maxResearchPerWorkspace", 1000);
        }
    }

    private Fixture fixture() {
        User user = new User();
        user.setEmail("prospect-" + UUID.randomUUID() + "@anlyzr.test");
        user.setPassword("unused");
        user.setName("Owner");
        user.setRole("founder");
        user = users.saveAndFlush(user);

        Project project = new Project();
        project.setUserId(user.getId());
        project.setName("Prospect Test Project");
        project.setOriginalIdea("Automated release verification for B2B engineering teams");
        project.setTargetCustomer("B2B SaaS engineering teams");
        project.setIcpBuyerRole("VP Engineering");
        project.setIcpIndustries(List.of("Developer Tools"));
        project.setIcpGeography("US");
        project.setIcpCompanySize("50-200");
        project = projects.saveAndFlush(project);

        return new Fixture(user, project);
    }

    private String bearer(Fixture f) {
        return "Bearer " + jwt.generateToken(f.user().getId(), f.user().getEmail());
    }

    private record Fixture(User user, Project project) {}
}
