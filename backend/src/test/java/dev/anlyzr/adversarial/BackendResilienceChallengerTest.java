package dev.anlyzr.adversarial;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.controlplane.BedrockBoardTaskProvider;
import dev.anlyzr.controlplane.BoardProviderException;
import dev.anlyzr.controlplane.BoardTaskProvider;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.research.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.core.exception.ApiCallTimeoutException;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.*;

import java.io.IOException;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BackendResilienceChallengerTest {

    private final ObjectMapper json = new ObjectMapper();

    @Mock private BedrockRuntimeClient mockBedrockClient;
    @Mock private TavilySearchClient mockTavilyClient;
    @Mock private BedrockMarketResearchClient mockBedrockSearchClient;
    @Mock private SourceRepository mockSourceRepo;
    @Mock private ClaimRepository mockClaimRepo;
    @Mock private EvidenceRepository mockEvidenceRepo;
    @Mock private HypothesisRepository mockHypothesisRepo;
    @Mock private HypothesisEvidenceLinkRepository mockLinkRepo;

    private SimulatedMarketResearchProvider simulatedProvider;
    private MarketResearchEngine engine;
    private Project sampleProject;
    private Hypothesis sampleHypothesis;

    private static final String VALID_BOARD_JSON = """
            {
              "summary": "Resilience test critique succeeded via fallback",
              "claims": [
                {
                  "key": "c1",
                  "statement": "Customers validate pricing",
                  "category": "pricing",
                  "confidence": 80
                }
              ],
              "evidence": [
                {
                  "claimKey": "c1",
                  "summary": "Survey finding",
                  "dimension": "pricing",
                  "strength": "medium",
                  "sourceTitle": "Survey Report",
                  "sourceUrl": "https://example.com/pricing-report",
                  "sourceType": "web"
                }
              ],
              "arguments": [
                {
                  "kind": "pro",
                  "statement": "Pricing is sustainable",
                  "status": "supported",
                  "evidenceRefs": ["c1"]
                }
              ],
              "criticalAssumptions": ["Customers have enterprise budget"],
              "experiments": [
                {
                  "type": "smoke_test",
                  "hypothesis": "Conversion > 5%",
                  "method": "Ad campaign",
                  "audience": "CTOs",
                  "metricLabel": "Signups",
                  "successCriteria": "> 10 signups"
                }
              ]
            }
            """;

    private ConverseResponse createConverseResponse(String rawText) {
        return ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(rawText))
                                .build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(100).outputTokens(50).build())
                .build();
    }

    @BeforeEach
    void setUp() {
        simulatedProvider = new SimulatedMarketResearchProvider();
        engine = new MarketResearchEngine(
                mockTavilyClient,
                mockBedrockSearchClient,
                simulatedProvider,
                mockSourceRepo,
                mockClaimRepo,
                mockEvidenceRepo,
                mockHypothesisRepo,
                mockLinkRepo
        );

        sampleProject = new Project();
        sampleProject.setId("proj-challenger-1");
        sampleProject.setName("Adversarial Test Project");
        sampleProject.setTargetCustomer("Cloud Architects");
        sampleProject.setOriginalIdea("Automated cloud cost governance");

        sampleHypothesis = new Hypothesis();
        sampleHypothesis.setId("hyp-challenger-1");
        sampleHypothesis.setProjectId("proj-challenger-1");
        sampleHypothesis.setStatement("Architects lack unified billing observability");
        sampleHypothesis.setCurrent(true);

        lenient().when(mockHypothesisRepo.findCurrentByProjectId(anyString()))
                .thenReturn(Optional.of(sampleHypothesis));
        lenient().when(mockSourceRepo.save(any(Source.class))).thenAnswer(i -> {
            Source s = i.getArgument(0);
            if (s.getId() == null) s.setId("src-" + System.nanoTime());
            return s;
        });
        lenient().when(mockClaimRepo.save(any(Claim.class))).thenAnswer(i -> {
            Claim c = i.getArgument(0);
            if (c.getId() == null) c.setId("cl-" + System.nanoTime());
            return c;
        });
        lenient().when(mockEvidenceRepo.save(any(Evidence.class))).thenAnswer(i -> {
            Evidence e = i.getArgument(0);
            if (e.getId() == null) e.setId("ev-" + System.nanoTime());
            return e;
        });
    }

    // =========================================================================
    // 1. BEDROCK CANDIDATE FAILURE SCENARIOS & FALLBACK RESILIENCE
    // =========================================================================

    @Test
    @DisplayName("Bedrock Fallback: Primary model invalid ID (ValidationException) cascades to fallback model and succeeds")
    void testBedrockFallback_InvalidModelId() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("us.anthropic.claude-3-5-haiku-20241022-v1:0".equals(req.modelId())) {
                throw ValidationException.builder().message("The provided model identifier is invalid.").build();
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("us.anthropic.claude-3-5-haiku-20241022-v1:0");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("problem_investigator", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Primary model access denied / use case details not submitted cascades to fallback model and succeeds")
    void testBedrockFallback_AccessDenied_UseCaseDetailsNotSubmitted() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("eu.anthropic.claude-haiku-4-5-20251001-v1:0".equals(req.modelId())) {
                throw (BedrockRuntimeException) BedrockRuntimeException.builder()
                        .message("Model use case details have not been submitted for this account.")
                        .build();
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("eu.anthropic.claude-haiku-4-5-20251001-v1:0");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("defender", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Primary model AccessDeniedException (IAM policy) cascades to fallback model and succeeds")
    void testBedrockFallback_AccessDeniedException() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("restricted-model".equals(req.modelId())) {
                throw AccessDeniedException.builder().message("User is not authorized to perform: bedrock:InvokeModel").build();
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("restricted-model");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("prosecutor", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Primary model timeout (ApiCallTimeoutException) cascades to fallback model and succeeds")
    void testBedrockFallback_ApiCallTimeout() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("slow-primary-model".equals(req.modelId())) {
                throw ApiCallTimeoutException.builder().message("Client execution timeout exceeded").build();
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("slow-primary-model");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("judge", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Primary model malformed JSON response cascades to fallback model and succeeds")
    void testBedrockFallback_MalformedJson() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("flaky-model".equals(req.modelId())) {
                return createConverseResponse("```json\n{ not valid json at all ... unclosed\n```");
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("flaky-model");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("experiment_designer", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Primary model invalid schema (missing summary or invalid confidence) cascades to fallback model")
    void testBedrockFallback_InvalidSchemaContent() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        // Blank summary violates BoardTaskProvider.validateResult
        String invalidSchemaJson = "{\"summary\":\"   \",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            if ("primary-bad-schema".equals(req.modelId())) {
                return createConverseResponse(invalidSchemaJson);
            }
            return createConverseResponse(VALID_BOARD_JSON);
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("primary-bad-schema");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("judge", "Cloud Cost Tool", "Architects");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(2);
    }

    @Test
    @DisplayName("Bedrock Fallback: Multi-hop cascade across 4 models (Validation -> Timeout -> Throttled -> Success)")
    void testBedrockFallback_MultiHopCascade() throws Exception {
        AtomicInteger invocationCount = new AtomicInteger(0);

        when(mockBedrockClient.converse(any(ConverseRequest.class))).thenAnswer(inv -> {
            ConverseRequest req = inv.getArgument(0);
            invocationCount.incrementAndGet();
            switch (req.modelId()) {
                case "candidate-1" -> throw ValidationException.builder().message("Invalid model candidate 1").build();
                case "candidate-2" -> throw ApiCallTimeoutException.builder().message("Timeout on candidate 2").build();
                case "candidate-3" -> throw ThrottlingException.builder().message("Rate limit on candidate 3").build();
                case "candidate-4" -> { return createConverseResponse(VALID_BOARD_JSON); }
                default -> throw new IllegalStateException("Unexpected modelId " + req.modelId());
            }
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockBedrockClient);
        provider.setModel("candidate-1");
        provider.setFallbackModels("candidate-2, candidate-3, candidate-4");

        BoardTaskProvider.ProviderResult result = provider.execute("prosecutor", "Multi Hop", "Customer");

        assertThat(result).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Resilience test critique succeeded via fallback");
        assertThat(invocationCount.get()).isEqualTo(4);
    }

    // =========================================================================
    // 2. MARKET RESEARCH ENGINE FAILURE SCENARIOS & CASCADE RESILIENCE
    // =========================================================================

    @Test
    @DisplayName("MarketResearchEngine: BedrockMantlesearch throws 401 Unauthorized -> cascades to Tavily")
    void testMarketResearch_Bedrock401_CascadesToTavily() {
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable", new IOException("HTTP 401 Unauthorized")));

        when(mockTavilyClient.isConfigured()).thenReturn(true);
        TavilySearchDto.SearchResultItem tavilyItem = new TavilySearchDto.SearchResultItem(
                "Tavily Fallback Source",
                "https://techcrunch.com/2026/devops-cost-report",
                "DevOps teams report cloud overspending",
                0.89,
                "2026-04-10"
        );
        TavilySearchDto.SearchResponse tavilyResponse = new TavilySearchDto.SearchResponse(
                "Tavily summary", "devops query", 0.5, List.of(tavilyItem)
        );
        when(mockTavilyClient.search(anyString(), anyString(), any()))
                .thenReturn(Optional.of(tavilyResponse));

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("tavily");
        assertThat(result.isSynthetic()).isFalse();
        assertThat(result.sourcesCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("MarketResearchEngine: BedrockMantlesearch throws 404 Not Found -> cascades to Tavily -> cascades to Simulation without 503")
    void testMarketResearch_Bedrock404_CascadesToSimulation() {
        // Bedrock throws 404
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable", new IOException("HTTP 404 Endpoint Not Found")));

        // Tavily not configured
        when(mockTavilyClient.isConfigured()).thenReturn(false);

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
        assertThat(result.claimsCount()).isGreaterThan(0);
        assertThat(result.evidenceCount()).isGreaterThan(0);
        // Verify evidence and claims were saved safely
        verify(mockClaimRepo, atLeastOnce()).save(any(Claim.class));
        verify(mockEvidenceRepo, atLeastOnce()).save(any(Evidence.class));
    }

    @Test
    @DisplayName("MarketResearchEngine: BedrockMantlesearch returns empty results -> cascades to Simulation without 503")
    void testMarketResearch_BedrockEmptyResults_CascadesToSimulation() {
        // Bedrock returns empty list
        BedrockMarketResearchClient.ResearchResponse emptyResponse = new BedrockMarketResearchClient.ResearchResponse(
                "query", "answer", List.of(), 10, 10
        );
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenReturn(Optional.of(emptyResponse));

        when(mockTavilyClient.isConfigured()).thenReturn(false);

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
    }

    @Test
    @DisplayName("MarketResearchEngine: BedrockMantlesearch corrupted payload -> cascades to Simulation without 503")
    void testMarketResearch_BedrockCorruptedPayload_CascadesToSimulation() {
        // Bedrock search throws exception due to corrupted JSON / ungrounded response
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS research did not complete", new IllegalArgumentException("Malformed JSON payload")));

        when(mockTavilyClient.isConfigured()).thenReturn(false);

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
        assertThat(result.sourcesCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("MarketResearchEngine: Both Bedrock and Tavily throw exceptions -> graceful cascade to Simulation with zero 503")
    void testMarketResearch_BothBedrockAndTavilyFail_CascadesToSimulation() {
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable", new IOException("Connection refused")));

        when(mockTavilyClient.isConfigured()).thenReturn(true);
        when(mockTavilyClient.search(anyString(), anyString(), any()))
                .thenThrow(new RuntimeException("Tavily 504 Gateway Timeout"));

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
        assertThat(result.evidenceCount()).isGreaterThan(0);
    }

    @Test
    @DisplayName("MarketResearchEngine: Auto provider with Bedrock selected cascades gracefully through Tavily to Simulation")
    void testMarketResearch_AutoProviderCascade() {
        when(mockBedrockSearchClient.isSelected()).thenReturn(true);
        when(mockBedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable"));

        when(mockTavilyClient.isConfigured()).thenReturn(false);

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "auto", "basic", null));

        assertThat(result).isNotNull();
        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
    }
}
