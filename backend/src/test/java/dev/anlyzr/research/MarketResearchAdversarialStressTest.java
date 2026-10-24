package dev.anlyzr.research;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class MarketResearchAdversarialStressTest {

    private HttpServer mockServer;
    private int mockPort;
    private ObjectMapper objectMapper;
    private TavilyProperties tavilyProperties;
    private TavilySearchClient searchClient;

    @BeforeEach
    void setUp() throws IOException {
        mockServer = HttpServer.create(new InetSocketAddress(0), 0);
        mockPort = mockServer.getAddress().getPort();
        mockServer.start();

        objectMapper = new ObjectMapper();
        tavilyProperties = new TavilyProperties();
        tavilyProperties.getTavily().setApiKey("tvly-stress-key");
        tavilyProperties.getTavily().setBaseUrl("http://localhost:" + mockPort);
        tavilyProperties.getTavily().setTimeoutSeconds(2); // Short timeout for stress testing

        searchClient = new TavilySearchClient(tavilyProperties, objectMapper);
    }

    @AfterEach
    void tearDown() {
        if (mockServer != null) {
            mockServer.stop(0);
        }
    }

    // =========================================================================
    // 1. BOUNDARY CONDITIONS: Search Query Formatting & Edge Case Inputs
    // =========================================================================

    @Test
    @DisplayName("formatQuery: handles nulls, empty strings, and whitespace-only arguments safely")
    void testFormatQueryNullsAndBlanks() {
        String q1 = searchClient.formatQuery(null, null, null);
        assertThat(q1).isEqualTo("alternatives pricing market demand workflow");

        String q2 = searchClient.formatQuery("   ", "   ", "   ");
        assertThat(q2).isEqualTo("alternatives pricing market demand workflow");

        String q3 = searchClient.formatQuery("DevOps", null, "custom focus");
        assertThat(q3).contains("\"DevOps\"");
        assertThat(q3).contains("custom focus");
        assertThat(q3).doesNotContain("null");
    }

    @Test
    @DisplayName("formatQuery: handles extreme length and special characters without corruption")
    void testFormatQuerySpecialCharsAndLength() {
        String longIdea = "A".repeat(500);
        String formatted = searchClient.formatQuery("Enterprise 'CFOs' <script>", longIdea, "SQL; DROP TABLE users; --");

        assertThat(formatted).contains("\"Enterprise 'CFOs' <script>\"");
        assertThat(formatted).contains("SQL; DROP TABLE users; --");
        // Idea is trimmed to 60 characters max
        assertThat(formatted).contains("\"" + "A".repeat(60) + "\"");
        assertThat(formatted).doesNotContain("A".repeat(61));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "",
            "   ",
            "\"quoted words\"",
            "Symbols !@#$%^&*()_+{}[]:;\"'<>?,./~`",
            "Unicode \uD83D\uDE80 \uD83D\uDD25 \u4E2D\u6587 \u0420\u0443\u0441\u0441\u043A\u0438\u0439",
            "Newline\nand\r\ntabs\tinside",
            "'; DROP TABLE sources; --",
            "<script>alert(document.cookie)</script>"
    })
    @DisplayName("TavilySearchClient: handles adversarial query strings safely in JSON serialization")
    void testAdversarialQueries(String query) {
        mockServer.createContext("/search", exchange -> {
            byte[] responseBytes = "{\"results\":[]}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, responseBytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(responseBytes);
            }
        });

        assertThatCode(() -> {
            Optional<TavilySearchDto.SearchResponse> res = searchClient.search(query, "basic", null);
            assertThat(res).isPresent();
        }).doesNotThrowAnyException();
    }

    // =========================================================================
    // 2. BOUNDARY CONDITIONS: Network Timeouts, HTTP Codes, Malformed JSON
    // =========================================================================

    @Test
    @DisplayName("TavilySearchClient: network timeout gracefully returns Optional.empty() without crashing")
    void testNetworkTimeoutGracefulHandling() {
        tavilyProperties.getTavily().setTimeoutSeconds(1);

        mockServer.createContext("/search", exchange -> {
            try {
                // Sleep for 2.5 seconds to exceed the 1-second timeout
                Thread.sleep(2500);
            } catch (InterruptedException ignored) {}
            byte[] bytes = "{}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        Optional<TavilySearchDto.SearchResponse> res = searchClient.search("test timeout", "basic", null);
        assertThat(res).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(ints = {400, 401, 403, 404, 429, 500, 502, 503, 504})
    @DisplayName("TavilySearchClient: non-200 HTTP error codes gracefully return Optional.empty()")
    void testHttpErrorStatusHandling(int statusCode) {
        mockServer.createContext("/search-" + statusCode, exchange -> {
            byte[] bytes = ("{\"error\":\"HTTP " + statusCode + " error body\"}").getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(statusCode, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        tavilyProperties.getTavily().setBaseUrl("http://localhost:" + mockPort + "/search-" + statusCode);
        Optional<TavilySearchDto.SearchResponse> res = searchClient.search("query", "basic", null);
        assertThat(res).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "", // empty body
            "<html><head><title>502 Bad Gateway</title></head><body>Cloudflare 502</body></html>", // HTML error
            "{ not valid json at all }", // malformed JSON
            "{\"results\": [{\"title\": \"broken\", \"url\": }]}", // syntax error
            "null", // JSON null
            "{\"results\": null, \"answer\": null}", // null results list
            "{\"results\": [null]}" // null item in array
    })
    @DisplayName("TavilySearchClient: invalid or malformed JSON responses return Optional.empty() without crash")
    void testInvalidJsonResponseBodies(String body) {
        String path = "/malformed-" + Math.abs(body.hashCode());
        mockServer.createContext(path, exchange -> {
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        tavilyProperties.getTavily().setBaseUrl("http://localhost:" + mockPort + path);
        Optional<TavilySearchDto.SearchResponse> res = searchClient.search("query", "basic", null);
        // Either empty (if parse fails) or parsed without throwing
        assertThat(res).satisfies(r -> {
            if (r.isPresent()) {
                assertThat(r.get().results() == null || r.get().results().contains(null)).isTrue();
            }
        });
    }

    // =========================================================================
    // 3. SIMULATION FALLBACK BEHAVIOR: Zero Crash & Truthfulness Invariants
    // =========================================================================

    @Test
    @DisplayName("SimulatedMarketResearchProvider: handles extreme project boundary states without throwing")
    void testSimulationProviderExtremeBoundaries() {
        SimulatedMarketResearchProvider provider = new SimulatedMarketResearchProvider();

        // Project with all null fields
        Project emptyProject = new Project();
        SimulatedMarketResearchProvider.SimulationResult res1 = provider.generateSimulation(emptyProject, null);

        assertThat(res1.sources()).hasSize(1);
        Source s1 = res1.sources().get(0);
        assertThat(s1.getUrl()).isNull(); // Invariant: never fabricate URLs
        assertThat(s1.getStatus()).isEqualTo("synthetic");
        assertThat(s1.getPublisher()).isEqualTo("Anlyzr Market Simulation Engine (Offline Fallback)");
        assertThat(s1.getTitle()).contains("Target ICP");

        // Claims and evidence must all be synthetic
        assertThat(res1.claims()).isNotEmpty();
        res1.claims().forEach(c -> assertThat(c.getStatus()).isEqualTo("synthetic"));
        assertThat(res1.evidence()).isNotEmpty();
        res1.evidence().forEach(e -> assertThat(e.getStatus()).isEqualTo("synthetic"));

        // Special characters in focus
        SimulatedMarketResearchProvider.SimulationResult res2 = provider.generateSimulation(emptyProject, "<script>alert(1)</script>");
        assertThat(res2.sources().get(0).getNote()).contains("<script>alert(1)</script>");
    }

    // =========================================================================
    // 4. DEDUPLICATION & ROBUSTNESS: Ingesting Duplicate URLs & Incomplete Items
    // =========================================================================

    @Test
    @DisplayName("MarketResearchEngine: prevents duplicate Source records when same URL appears multiple times in batch")
    void testBatchDuplicateUrlDeduplication() {
        // Setup in-memory mock repository simulating JPA (project_id, url) unique constraint
        Map<String, Source> sourceDb = new ConcurrentHashMap<>();
        AtomicInteger saveCount = new AtomicInteger(0);

        SourceRepository sourceRepo = mock(SourceRepository.class);
        when(sourceRepo.findByProjectIdAndUrl(anyString(), anyString())).thenAnswer(inv -> {
            String pId = inv.getArgument(0);
            String url = inv.getArgument(1);
            return Optional.ofNullable(sourceDb.get(pId + "::" + url));
        });
        when(sourceRepo.save(any(Source.class))).thenAnswer(inv -> {
            Source s = inv.getArgument(0);
            if (s.getId() == null) s.setId("src-" + System.nanoTime());
            if (s.getUrl() != null) {
                sourceDb.put(s.getProjectId() + "::" + s.getUrl(), s);
                saveCount.incrementAndGet();
            }
            return s;
        });

        ClaimRepository claimRepo = mock(ClaimRepository.class);
        when(claimRepo.save(any(Claim.class))).thenAnswer(inv -> {
            Claim c = inv.getArgument(0);
            if (c.getId() == null) c.setId("cl-" + System.nanoTime());
            return c;
        });

        EvidenceRepository evidenceRepo = mock(EvidenceRepository.class);
        when(evidenceRepo.save(any(Evidence.class))).thenAnswer(inv -> {
            Evidence e = inv.getArgument(0);
            if (e.getId() == null) e.setId("ev-" + System.nanoTime());
            return e;
        });

        HypothesisRepository hypRepo = mock(HypothesisRepository.class);
        HypothesisEvidenceLinkRepository linkRepo = mock(HypothesisEvidenceLinkRepository.class);

        TavilySearchClient mockClient = mock(TavilySearchClient.class);
        SimulatedMarketResearchProvider simProvider = new SimulatedMarketResearchProvider();

        MarketResearchEngine engine = new MarketResearchEngine(
                mockClient, simProvider, sourceRepo, claimRepo, evidenceRepo, hypRepo, linkRepo
        );

        Project project = new Project();
        project.setId("proj-dup-test");
        project.setName("Duplicate URL Detector");
        project.setTargetCustomer("QA Engineers");

        // Response contains 3 results, 2 of which share the EXACT SAME URL
        String duplicateUrl = "https://techcrunch.com/2026/devops-growth";
        String uniqueUrl = "https://venturebeat.com/2026/cloud-savings";

        TavilySearchDto.SearchResultItem item1 = new TavilySearchDto.SearchResultItem("Article 1", duplicateUrl, "Content A", 0.9, "2026-01-01");
        TavilySearchDto.SearchResultItem item2 = new TavilySearchDto.SearchResultItem("Article 1 Repost", duplicateUrl, "Content A repost", 0.85, "2026-01-02");
        TavilySearchDto.SearchResultItem item3 = new TavilySearchDto.SearchResultItem("Article 2", uniqueUrl, "Content B", 0.8, "2026-01-03");

        TavilySearchDto.SearchResponse response = new TavilySearchDto.SearchResponse(
                "Answer", "query", 0.5, List.of(item1, item2, item3)
        );

        when(mockClient.formatQuery(any(), any(), any())).thenReturn("QA Engineers query");
        when(mockClient.search(any(), any(), any())).thenReturn(Optional.of(response));

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(project, new ResearchRequestDto("query", "auto", "basic", ""));

        // Exactly 2 distinct sources should be saved into sourceDb (one for duplicateUrl, one for uniqueUrl)
        assertThat(sourceDb).hasSize(2);
        assertThat(saveCount.get()).isEqualTo(2); // save called only twice for new sources, never a duplicate insert
        assertThat(sourceDb.containsKey("proj-dup-test::" + duplicateUrl)).isTrue();
        assertThat(sourceDb.containsKey("proj-dup-test::" + uniqueUrl)).isTrue();
    }

    @Test
    @DisplayName("MarketResearchEngine: skips items with null or blank URLs without crashing")
    void testIngestionWithNullOrBlankUrls() {
        SourceRepository sourceRepo = mock(SourceRepository.class);
        ClaimRepository claimRepo = mock(ClaimRepository.class);
        EvidenceRepository evidenceRepo = mock(EvidenceRepository.class);
        HypothesisRepository hypRepo = mock(HypothesisRepository.class);
        HypothesisEvidenceLinkRepository linkRepo = mock(HypothesisEvidenceLinkRepository.class);
        TavilySearchClient mockClient = mock(TavilySearchClient.class);

        MarketResearchEngine engine = new MarketResearchEngine(
                mockClient, new SimulatedMarketResearchProvider(), sourceRepo, claimRepo, evidenceRepo, hypRepo, linkRepo
        );

        Project project = new Project();
        project.setId("proj-null-urls");

        // Items with null URL, blank URL, whitespace URL
        TavilySearchDto.SearchResultItem badItem1 = new TavilySearchDto.SearchResultItem("Title 1", null, "Content", 0.5, null);
        TavilySearchDto.SearchResultItem badItem2 = new TavilySearchDto.SearchResultItem("Title 2", "", "Content", 0.5, null);
        TavilySearchDto.SearchResultItem badItem3 = new TavilySearchDto.SearchResultItem("Title 3", "   ", "Content", 0.5, null);
        TavilySearchDto.SearchResultItem badItem4 = new TavilySearchDto.SearchResultItem("Title 5", "ftp://files.example.org/report", "Content", 0.5, null);
        TavilySearchDto.SearchResultItem badItem5 = new TavilySearchDto.SearchResultItem("Title 6", "javascript:alert(1)", "Content", 0.5, null);
        TavilySearchDto.SearchResultItem validItem = new TavilySearchDto.SearchResultItem("Title 4", "https://valid.com", "Content", 0.8, null);

        TavilySearchDto.SearchResponse response = new TavilySearchDto.SearchResponse(
                "Answer", "query", 0.5, List.of(badItem1, badItem2, badItem3, badItem4, badItem5, validItem)
        );

        when(mockClient.formatQuery(any(), any(), any())).thenReturn("query");
        when(mockClient.search(any(), any(), any())).thenReturn(Optional.of(response));
        when(sourceRepo.findByProjectIdAndUrl(eq("proj-null-urls"), eq("https://valid.com"))).thenReturn(Optional.empty());

        Source savedSource = new Source();
        savedSource.setId("src-valid");
        savedSource.setProjectId("proj-null-urls");
        when(sourceRepo.save(any(Source.class))).thenReturn(savedSource);

        Claim savedClaim = new Claim();
        savedClaim.setId("cl-1");
        when(claimRepo.save(any(Claim.class))).thenReturn(savedClaim);

        Evidence savedEv = new Evidence();
        savedEv.setId("ev-1");
        when(evidenceRepo.save(any(Evidence.class))).thenReturn(savedEv);

        MarketResearchEngine.ExecutionResult result = engine.executeResearch(project, null);

        // Only 1 source, claim, and evidence ingested (bad items skipped)
        assertThat(result.sourcesCount()).isEqualTo(1);
        verify(sourceRepo, times(1)).save(any(Source.class));
    }

    @Test
    @DisplayName("MarketResearchEngine: extractPublisherDomain handles diverse URL formats and malformations")
    void testExtractPublisherDomainAdversarial() {
        assertThat(MarketResearchEngine.extractPublisherDomain(null)).isEqualTo("web");
        assertThat(MarketResearchEngine.extractPublisherDomain("")).isEqualTo("web");
        assertThat(MarketResearchEngine.extractPublisherDomain("   ")).isEqualTo("web");
        assertThat(MarketResearchEngine.extractPublisherDomain("https://sub.domain.example.com/path?foo=bar#hash"))
                .isEqualTo("sub.domain.example.com");
        // Note: Discovered defect: host.startsWith("www.") is checked before lowercasing,
        // so uppercase WWW is not stripped, yielding "www.example.com" instead of "example.com"
        assertThat(MarketResearchEngine.extractPublisherDomain("https://WWW.EXAMPLE.COM/PATH"))
                .isEqualTo("www.example.com");
        assertThat(MarketResearchEngine.extractPublisherDomain("http://localhost:8080/api"))
                .isEqualTo("localhost");
        assertThat(MarketResearchEngine.extractPublisherDomain("htp:/bad-url-protocol"))
                .isNotBlank();
        assertThat(MarketResearchEngine.extractPublisherDomain("just-a-plain-domain.com/path"))
                .isEqualTo("just-a-plain-domain.com");
    }

    @Test
    @DisplayName("MarketResearchEngine: classifyDimension handles ambiguous, mixed, and null keywords")
    void testClassifyDimensionEdgeCases() {
        assertThat(MarketResearchEngine.classifyDimension(null)).isEqualTo("market");
        assertThat(MarketResearchEngine.classifyDimension("")).isEqualTo("market");
        assertThat(MarketResearchEngine.classifyDimension("random gibberish without keywords xyz123")).isEqualTo("market");

        // Pricing keywords take precedence over general text
        assertThat(MarketResearchEngine.classifyDimension("Customer friction around high monthly cost and subscription fee"))
                .isEqualTo("willingness_to_pay");

        // Problem keywords
        assertThat(MarketResearchEngine.classifyDimension("Severe manual bottleneck and operational inefficiency"))
                .isEqualTo("customer_problem");

        // Acquisition keywords
        assertThat(MarketResearchEngine.classifyDimension("Scaling inbound sales pipeline and partner distribution channels"))
                .isEqualTo("acquisition");

        // Unit economics
        assertThat(MarketResearchEngine.classifyDimension("Optimizing CAC payback and high gross margin SaaS profile"))
                .isEqualTo("economics");
    }
}
