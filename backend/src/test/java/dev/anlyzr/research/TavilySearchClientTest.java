package dev.anlyzr.research;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

class TavilySearchClientTest {

    private HttpServer server;
    private int port;
    private ObjectMapper objectMapper;
    private TavilyProperties properties;
    private TavilySearchClient client;

    @BeforeEach
    void setUp() throws IOException {
        server = HttpServer.create(new InetSocketAddress(0), 0);
        port = server.getAddress().getPort();
        server.start();

        objectMapper = new ObjectMapper();
        properties = new TavilyProperties();
        properties.getTavily().setApiKey("tvly-test-api-key-12345");
        properties.getTavily().setBaseUrl("http://localhost:" + port);
        properties.getTavily().setTimeoutSeconds(5);

        client = new TavilySearchClient(properties, objectMapper);
    }

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    @DisplayName("formatQuery constructs structured query from customer ICP, project name, and focus")
    void testFormatQuery() {
        String query = client.formatQuery(
                "Mid-Market CFOs",
                "Continuous automated audit compliance platform",
                "ERP integration friction"
        );

        assertThat(query).contains("\"Mid-Market CFOs\"");
        assertThat(query).contains("ERP integration friction");
    }

    @Test
    @DisplayName("resolveApiKey honors request override, then properties, then fallback")
    void testResolveApiKey() {
        assertThat(client.resolveApiKey("override-key")).isEqualTo("override-key");
        assertThat(client.resolveApiKey(null)).isEqualTo("tvly-test-api-key-12345");

        properties.getTavily().setApiKey(null);
        assertThat(client.resolveApiKey(null)).isNull();
    }

    @Test
    @DisplayName("search successfully parses live HTTP 200 JSON response from Tavily API")
    void testLiveSearchSuccess() {
        String mockResponse = """
            {
              "answer": "B2B SaaS companies frequently encounter 10-15% margin erosion from manual auditing.",
              "query": "CFO compliance",
              "response_time": 0.42,
              "results": [
                {
                  "title": "State of Financial Auditing 2026",
                  "url": "https://techcrunch.com/2026/05/10/audit-tech-growth",
                  "content": "Mid-market finance leaders spend $40k annually on manual spreadsheet audits.",
                  "score": 0.92,
                  "published_date": "2026-05-10"
                },
                {
                  "title": "Gartner Mid-Market CFO Survey",
                  "url": "https://gartner.com/reports/cfo-priorities-2026",
                  "content": "78% of controllers cite reconciliation delays as top quarterly friction.",
                  "score": 0.88,
                  "published_date": "2026-04-18"
                }
              ]
            }
            """;

        server.createContext("/search", new HttpHandler() {
            @Override
            public void handle(HttpExchange exchange) throws IOException {
                byte[] bytes = mockResponse.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json");
                exchange.sendResponseHeaders(200, bytes.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(bytes);
                }
            }
        });

        Optional<TavilySearchDto.SearchResponse> resultOpt = client.search("CFO compliance", "advanced", null);

        assertThat(resultOpt).isPresent();
        TavilySearchDto.SearchResponse response = resultOpt.get();
        assertThat(response.answer()).contains("margin erosion");
        assertThat(response.results()).hasSize(2);

        TavilySearchDto.SearchResultItem first = response.results().get(0);
        assertThat(first.title()).isEqualTo("State of Financial Auditing 2026");
        assertThat(first.url()).isEqualTo("https://techcrunch.com/2026/05/10/audit-tech-growth");
        assertThat(first.publishedDate()).isEqualTo("2026-05-10");
        assertThat(first.score()).isEqualTo(0.92);
    }

    @Test
    @DisplayName("search gracefully returns empty Optional on 401 Unauthorized without throwing")
    void testSearch401Handling() {
        server.createContext("/search", exchange -> {
            byte[] bytes = "{\"error\":\"Invalid API Key\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(401, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        Optional<TavilySearchDto.SearchResponse> result = client.search("query", "basic", null);
        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("search gracefully returns empty Optional on 429 Rate Limit without throwing")
    void testSearch429Handling() {
        server.createContext("/search", exchange -> {
            byte[] bytes = "{\"error\":\"Monthly plan quota exceeded\"}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(429, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });

        Optional<TavilySearchDto.SearchResponse> result = client.search("query", "basic", null);
        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("search gracefully returns empty Optional when API key is unconfigured")
    void testSearchUnconfiguredKey() {
        properties.getTavily().setApiKey(null);
        Optional<TavilySearchDto.SearchResponse> result = client.search("query", "basic", null);
        assertThat(result).isEmpty();
    }

    @Test void actualRequestUsesContractAndMalformedResponseDoesNotBecomeResearch() {
        var captured = new java.util.concurrent.atomic.AtomicReference<com.fasterxml.jackson.databind.JsonNode>();
        server.createContext("/search", exchange -> {
            captured.set(objectMapper.readTree(exchange.getRequestBody()));
            byte[] bytes = "not-json".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        assertThat(client.search("Customer pain", "advanced", "override-test-key")).isEmpty();
        assertThat(captured.get().path("query").asText()).isEqualTo("Customer pain");
        assertThat(captured.get().path("api_key").asText()).isEqualTo("override-test-key");
        assertThat(captured.get().path("search_depth").asText()).isEqualTo("advanced");
        assertThat(captured.get().path("max_results").asInt()).isEqualTo(5);
    }

    @Test void networkTimeoutReturnsNoFabricatedResearchAndNextRequestCanRecover() {
        properties.getTavily().setTimeoutSeconds(1);
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        server.createContext("/search", exchange -> {
            if (calls.getAndIncrement() == 0) {
                try { Thread.sleep(1400); } catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); }
            }
            byte[] bytes = "{\"results\":[],\"answer\":\"Recovered\"}".getBytes(StandardCharsets.UTF_8);
            try {
                exchange.sendResponseHeaders(200, bytes.length);
                exchange.getResponseBody().write(bytes);
            } finally { exchange.close(); }
        });
        assertThat(client.search("timeout", "basic", null)).isEmpty();
        assertThat(client.search("retry", "basic", null)).isPresent();
        assertThat(calls).hasValue(2);
    }
}
