package dev.anlyzr.research;

import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MarketResearchEngineTest {

    @Mock private TavilySearchClient tavilySearchClient;
    @Mock private BedrockMarketResearchClient bedrockSearchClient;
    @Spy private SimulatedMarketResearchProvider simulatedProvider = new SimulatedMarketResearchProvider();
    @Mock private SourceRepository sourceRepository;
    @Mock private ClaimRepository claimRepository;
    @Mock private EvidenceRepository evidenceRepository;
    @Mock private HypothesisRepository hypothesisRepository;
    @Mock private HypothesisEvidenceLinkRepository linkRepository;

    @InjectMocks
    private MarketResearchEngine engine;

    private Project sampleProject;
    private Hypothesis sampleHypothesis;

    @BeforeEach
    void setUp() {
        sampleProject = new Project();
        sampleProject.setId("proj-eng-1");
        sampleProject.setName("Cloud Cost Guard");
        sampleProject.setTargetCustomer("DevOps Engineers");
        sampleProject.setOriginalIdea("Automated anomaly detection for AWS bill spikes.");
        sampleProject.setStage("idea");

        sampleHypothesis = new Hypothesis();
        sampleHypothesis.setId("hyp-1");
        sampleHypothesis.setProjectId("proj-eng-1");
        sampleHypothesis.setCategory("customer_problem");
        sampleHypothesis.setStatement("DevOps teams spend over 10 hours monthly auditing unexpected cloud bills.");
        sampleHypothesis.setCurrent(true);

        lenient().when(hypothesisRepository.findCurrentByProjectId("proj-eng-1"))
                .thenReturn(Optional.of(sampleHypothesis));

        lenient().when(sourceRepository.save(any(Source.class))).thenAnswer(i -> {
            Source s = i.getArgument(0);
            if (s.getId() == null) s.setId("src-" + System.nanoTime());
            return s;
        });
        lenient().when(claimRepository.save(any(Claim.class))).thenAnswer(i -> {
            Claim c = i.getArgument(0);
            if (c.getId() == null) c.setId("cl-" + System.nanoTime());
            return c;
        });
        lenient().when(evidenceRepository.save(any(Evidence.class))).thenAnswer(i -> {
            Evidence e = i.getArgument(0);
            if (e.getId() == null) e.setId("ev-" + System.nanoTime());
            return e;
        });
    }

    @Test
    @DisplayName("executeResearch ingests live Tavily findings into genuine Source records with real URLs and domains")
    void testLiveSearchIngestion() {
        TavilySearchDto.SearchResultItem item1 = new TavilySearchDto.SearchResultItem(
                "AWS Cloud Spend Overrun Report 2026",
                "https://venturebeat.com/2026/04/cloud-spend-report",
                "Companies with 50-200 engineers report 22% monthly budget overruns due to unmonitored resources.",
                0.91,
                "2026-04-15"
        );
        TavilySearchDto.SearchResultItem item2 = new TavilySearchDto.SearchResultItem(
                "Pricing and ROI of DevOps Observability Tools",
                "https://gartner.com/devops/observability-pricing",
                "Annual budget for observability tools ranges from $15k to $60k depending on seat count.",
                0.87,
                "2026-03-22"
        );
        TavilySearchDto.SearchResponse mockResponse = new TavilySearchDto.SearchResponse(
                "Key pain point is unmonitored GPU and container clusters.",
                "DevOps AWS cost",
                0.35,
                List.of(item1, item2)
        );

        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("DevOps AWS cost");
        when(tavilySearchClient.search(eq("DevOps AWS cost"), anyString(), any()))
                .thenReturn(Optional.of(mockResponse));
        when(sourceRepository.findByProjectIdAndUrl(eq("proj-eng-1"), anyString()))
                .thenReturn(Optional.empty());

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject, null);

        assertThat(result.provider()).isEqualTo("tavily");
        assertThat(result.isSynthetic()).isFalse();
        assertThat(result.sourcesCount()).isEqualTo(2);

        ArgumentCaptor<Source> sourceCaptor = ArgumentCaptor.forClass(Source.class);
        verify(sourceRepository, times(2)).save(sourceCaptor.capture());

        List<Source> savedSources = sourceCaptor.getAllValues();
        Source firstSource = savedSources.get(0);
        assertThat(firstSource.getUrl()).isEqualTo("https://venturebeat.com/2026/04/cloud-spend-report");
        assertThat(firstSource.getPublisher()).isEqualTo("venturebeat.com");
        assertThat(firstSource.getStatus()).isEqualTo("retrieved");
        assertThat(firstSource.getNote()).contains("[Published: 2026-04-15]");

        Source secondSource = savedSources.get(1);
        assertThat(secondSource.getUrl()).isEqualTo("https://gartner.com/devops/observability-pricing");
        assertThat(secondSource.getPublisher()).isEqualTo("gartner.com");

        // Verify Evidence and Hypothesis linking
        verify(evidenceRepository, times(2)).save(any(Evidence.class));
        verify(linkRepository, times(2)).save(any(HypothesisEvidenceLink.class));
    }

    @Test
    @DisplayName("executeResearch guarantees (project_id, url) uniqueness and prevents duplicate Source insertion")
    void testUniqueProjectSourceUrl() {
        String existingUrl = "https://techcrunch.com/2026/02/aws-bill-shock";
        Source existingSource = new Source();
        existingSource.setId("src-existing-1");
        existingSource.setProjectId("proj-eng-1");
        existingSource.setUrl(existingUrl);
        existingSource.setTitle("Prior AWS Bill Shock Article");
        existingSource.setPublisher("techcrunch.com");
        existingSource.setStatus("verified");

        TavilySearchDto.SearchResultItem duplicateItem = new TavilySearchDto.SearchResultItem(
                "Duplicate AWS Bill Shock Story",
                existingUrl,
                "DevOps teams struggle with billing alarms.",
                0.85,
                "2026-02-10"
        );

        TavilySearchDto.SearchResponse mockResponse = new TavilySearchDto.SearchResponse(
                "AWS bills summary", "AWS bills", 0.2, List.of(duplicateItem)
        );

        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("AWS bills");
        when(tavilySearchClient.search(any(), any(), any())).thenReturn(Optional.of(mockResponse));
        when(sourceRepository.findByProjectIdAndUrl("proj-eng-1", existingUrl))
                .thenReturn(Optional.of(existingSource));

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject, null);

        assertThat(result.sourcesCount()).isEqualTo(1);
        // sourceRepository.save should NOT be called for an existing URL (reused)
        verify(sourceRepository, never()).save(argThat(s -> s.getId() == null));
        // Evidence should link to existing source ID
        verify(evidenceRepository).save(argThat(e -> "src-existing-1".equals(e.getSourceId())));
    }

    @Test
    @DisplayName("live search failure does not fabricate or persist evidence")
    void liveSearchFailureAddsNoEvidence() {
        when(tavilySearchClient.isConfigured()).thenReturn(true);
        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("DevOps AWS cost");
        // Simulate network failure or missing API key
        when(tavilySearchClient.search(any(), any(), any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "verified", "basic", null)))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("503 SERVICE_UNAVAILABLE")
                .hasMessageContaining("no evidence was added");

        verify(sourceRepository, never()).save(any());
        verify(claimRepository, never()).save(any());
        verify(evidenceRepository, never()).save(any());
        verify(simulatedProvider, never()).generateSimulation(any(), any());
    }

    @Test
    @DisplayName("live search with empty or unusable results does not fabricate evidence")
    void emptyLiveSearchAddsNoEvidence() {
        when(tavilySearchClient.isConfigured()).thenReturn(true);
        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("DevOps AWS cost");
        when(tavilySearchClient.search(any(), any(), any())).thenReturn(Optional.of(
                new TavilySearchDto.SearchResponse("", "query", 0.0,
                        List.of(
                                new TavilySearchDto.SearchResultItem("Missing URL", "", "", 0.2, null),
                                new TavilySearchDto.SearchResultItem("Relative URL", "/article", "", 0.2, null),
                                new TavilySearchDto.SearchResultItem("Script URL", "javascript:alert(1)", "", 0.2, null),
                                new TavilySearchDto.SearchResultItem("No host", "https:///article", "", 0.2, null),
                                new TavilySearchDto.SearchResultItem("Malformed", "not a URL", "", 0.2, null)
                        ))));

        assertThatThrownBy(() -> engine.executeResearch(sampleProject, null))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("no usable sources");
        verify(sourceRepository, never()).save(any());
        verify(claimRepository, never()).save(any());
        verify(evidenceRepository, never()).save(any());
    }

    @Test
    @DisplayName("explicit synthetic provider still produces marked simulation")
    void explicitSimulationStillWorks() {
        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "synthetic", "basic", null));

        assertThat(result.provider()).isEqualTo("simulated");
        assertThat(result.isSynthetic()).isTrue();
        verify(sourceRepository).save(argThat(s -> "synthetic".equals(s.getStatus()) && s.getUrl() == null));
        verifyNoInteractions(tavilySearchClient);
    }

    @Test
    @DisplayName("existing-business research uses the same engine with subject, goal, geography, and website context")
    void existingBusinessBuildsGoalAwareQuery() {
        sampleProject.setName("Acme Analytics");
        sampleProject.setSubjectType("EXISTING_BUSINESS");
        sampleProject.setAnalysisGoal("ENTER_NEW_MARKET");
        sampleProject.setSubjectDescription("Retail analytics platform");
        sampleProject.setGeography("Poland");
        sampleProject.setWebsite("https://acme.example");
        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("business query");
        when(tavilySearchClient.search(any(), any(), any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> engine.executeResearch(sampleProject, null))
                .isInstanceOf(ResponseStatusException.class);

        ArgumentCaptor<String> subject = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> focus = ArgumentCaptor.forClass(String.class);
        verify(tavilySearchClient).formatQuery(eq("DevOps Engineers"), subject.capture(), focus.capture());
        assertThat(subject.getValue()).isEqualTo("Retail analytics platform");
        assertThat(focus.getValue()).contains("target market competitors pricing barriers demand signals", "Poland", "https://acme.example");
    }

    @Test
    @DisplayName("classifyDimension correctly maps search text across 7 canonical dimensions")
    void testDimensionClassification() {
        assertThat(MarketResearchEngine.classifyDimension("Pricing and annual subscription tiers cost $50/mo"))
                .isEqualTo("willingness_to_pay");
        assertThat(MarketResearchEngine.classifyDimension("Severe workflow friction and manual spreadsheet bottleneck"))
                .isEqualTo("customer_problem");
        assertThat(MarketResearchEngine.classifyDimension("Organic search volume and customer adoption surge"))
                .isEqualTo("demand");
        assertThat(MarketResearchEngine.classifyDimension("Key competitor alternative vs existing legacy incumbent"))
                .isEqualTo("differentiation");
        assertThat(MarketResearchEngine.classifyDimension("Cold outbound sales pipeline and distribution channel"))
                .isEqualTo("acquisition");
        assertThat(MarketResearchEngine.classifyDimension("Gross margin and CAC payback period unit economics"))
                .isEqualTo("economics");
        assertThat(MarketResearchEngine.classifyDimension("General industry landscape and macroeconomic climate"))
                .isEqualTo("market");
    }

    @Test
    @DisplayName("extractPublisherDomain parses clean hostnames without protocol or www")
    void testExtractPublisherDomain() {
        assertThat(MarketResearchEngine.extractPublisherDomain("https://www.techcrunch.com/2026/article"))
                .isEqualTo("techcrunch.com");
        assertThat(MarketResearchEngine.extractPublisherDomain("http://sub.domain.co.uk/page?id=123"))
                .isEqualTo("sub.domain.co.uk");
        assertThat(MarketResearchEngine.extractPublisherDomain("https://bloomberg.com:8080/news"))
                .isEqualTo("bloomberg.com");
    }

    @Test
    @DisplayName("Bedrock research succeeds and returns provider bedrock")
    void testBedrockSearchSuccess() {
        BedrockMarketResearchClient.ResearchResultItem item = new BedrockMarketResearchClient.ResearchResultItem(
                "AWS Cloud Report",
                "https://aws.amazon.com/blogs/report",
                "DevOps teams report 30% cost savings with automation.",
                "2026-05-01",
                0.9
        );
        BedrockMarketResearchClient.ResearchResponse response = new BedrockMarketResearchClient.ResearchResponse(
                "query",
                "Synthesis answer",
                List.of(item),
                100,
                50
        );
        when(bedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenReturn(Optional.of(response));
        when(sourceRepository.findByProjectIdAndUrl(eq("proj-eng-1"), anyString()))
                .thenReturn(Optional.empty());

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result.provider()).isEqualTo("bedrock");
        assertThat(result.isSynthetic()).isFalse();
        assertThat(result.sourcesCount()).isEqualTo(1);
        assertThat(result.evidenceCount()).isEqualTo(1);
        verify(evidenceRepository).save(any(Evidence.class));
    }

    @Test
    @DisplayName("Bedrock search failure falls back to Tavily when Tavily is configured")
    void testBedrockSearchFailsFallsBackToTavily() {
        when(bedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable"));

        when(tavilySearchClient.isConfigured()).thenReturn(true);
        TavilySearchDto.SearchResultItem tavilyItem = new TavilySearchDto.SearchResultItem(
                "Tavily Article",
                "https://techcrunch.com/article",
                "Tavily content",
                0.88,
                "2026-04-01"
        );
        TavilySearchDto.SearchResponse tavilyResponse = new TavilySearchDto.SearchResponse(
                "Tavily answer", "query", 0.5, List.of(tavilyItem)
        );
        when(tavilySearchClient.search(anyString(), anyString(), any()))
                .thenReturn(Optional.of(tavilyResponse));
        when(sourceRepository.findByProjectIdAndUrl(eq("proj-eng-1"), anyString()))
                .thenReturn(Optional.empty());

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null));

        assertThat(result.provider()).isEqualTo("tavily");
        assertThat(result.isSynthetic()).isFalse();
        assertThat(result.sourcesCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("An explicit Bedrock run fails when no external provider returns citations")
    void testBedrockSearchFailsWithoutSimulation() {
        when(bedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable"));

        when(tavilySearchClient.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "bedrock", "basic", null)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("503");
        verifyNoInteractions(simulatedProvider, sourceRepository, evidenceRepository);
    }

    @Test
    @DisplayName("External research refuses to save synthetic evidence when Bedrock fails")
    void testVerifiedProviderRoutesToSelectedBedrockWithoutSimulation() {
        when(bedrockSearchClient.isSelected()).thenReturn(true);
        when(bedrockSearchClient.search(anyString(), any(), any(), any()))
                .thenThrow(new IllegalStateException("AWS web research unavailable"));
        when(tavilySearchClient.isConfigured()).thenReturn(false);

        assertThatThrownBy(() -> engine.executeResearch(sampleProject,
                new ResearchRequestDto(null, "verified", "basic", null)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("No evidence was added");
        verify(bedrockSearchClient).search(anyString(), any(), any(), any());
        verifyNoInteractions(simulatedProvider, sourceRepository, evidenceRepository);
    }

    @Test
    @DisplayName("executeResearch performs external network I/O outside TransactionTemplate and opens transaction only for ingestion")
    void testExternalHttpSearchRunsOutsideTransactionTemplate() {
        java.util.concurrent.atomic.AtomicBoolean insideTxDuringSearch = new java.util.concurrent.atomic.AtomicBoolean(false);
        java.util.concurrent.atomic.AtomicBoolean txActive = new java.util.concurrent.atomic.AtomicBoolean(false);
        org.springframework.transaction.support.TransactionTemplate txTemplate =
                mock(org.springframework.transaction.support.TransactionTemplate.class);
        when(txTemplate.execute(any())).thenAnswer(inv -> {
            org.springframework.transaction.support.TransactionCallback<?> cb = inv.getArgument(0);
            txActive.set(true);
            try {
                return cb.doInTransaction(null);
            } finally {
                txActive.set(false);
            }
        });
        engine.setTransactionTemplate(txTemplate);

        TavilySearchDto.SearchResultItem item = new TavilySearchDto.SearchResultItem(
                "Cloud Cost Report", "https://example.com/cloud-cost", "Cloud spend analysis", 0.9, "2026-04-01"
        );
        when(tavilySearchClient.formatQuery(any(), any(), any())).thenReturn("Cloud cost");
        when(tavilySearchClient.search(anyString(), anyString(), any())).thenAnswer(inv -> {
            insideTxDuringSearch.set(txActive.get());
            return Optional.of(new TavilySearchDto.SearchResponse("Summary", "Cloud cost", 0.1, List.of(item)));
        });
        when(sourceRepository.findByProjectIdAndUrl(eq("proj-eng-1"), anyString())).thenReturn(Optional.empty());

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(sampleProject, null);

        assertThat(insideTxDuringSearch.get()).isFalse();
        assertThat(result.sourcesCount()).isEqualTo(1);
        verify(txTemplate, times(1)).execute(any());
    }
}
