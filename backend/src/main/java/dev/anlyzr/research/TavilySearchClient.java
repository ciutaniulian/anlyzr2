package dev.anlyzr.research;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Optional;

@Component
public class TavilySearchClient {
    private static final Logger log = LoggerFactory.getLogger(TavilySearchClient.class);

    private final TavilyProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    @Autowired
    public TavilySearchClient(TavilyProperties properties, ObjectMapper objectMapper) {
        this(properties, objectMapper, HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(Math.max(3, properties.getTavily().getTimeoutSeconds())))
                .build());
    }

    public TavilySearchClient(TavilyProperties properties, ObjectMapper objectMapper, HttpClient httpClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.httpClient = httpClient;
    }

    public String resolveApiKey(String overrideKey) {
        if (overrideKey != null && !overrideKey.isBlank()) {
            return overrideKey.trim();
        }
        if (properties.getTavily() != null && properties.getTavily().getApiKey() != null && !properties.getTavily().getApiKey().isBlank()) {
            return properties.getTavily().getApiKey().trim();
        }
        String envKey = System.getenv("TAVILY_API_KEY");
        if (envKey != null && !envKey.isBlank()) {
            return envKey.trim();
        }
        return null;
    }

    public boolean isConfigured() {
        return resolveApiKey(null) != null;
    }

    public String formatQuery(String targetCustomer, String ideaOrName, String focus) {
        StringBuilder sb = new StringBuilder();
        if (targetCustomer != null && !targetCustomer.isBlank()) {
            sb.append("\"").append(targetCustomer.trim()).append("\" ");
        }
        if (ideaOrName != null && !ideaOrName.isBlank()) {
            String clean = ideaOrName.trim();
            if (clean.length() > 60) {
                clean = clean.substring(0, 60);
            }
            sb.append("\"").append(clean).append("\" ");
        }
        if (focus != null && !focus.isBlank()) {
            sb.append(focus.trim()).append(" ");
        } else {
            sb.append("alternatives pricing market demand workflow");
        }
        return sb.toString().trim();
    }

    public Optional<TavilySearchDto.SearchResponse> search(String query, String depth, String overrideApiKey) {
        String apiKey = resolveApiKey(overrideApiKey);
        if (apiKey == null) {
            log.debug("Tavily search skipped: no API key configured");
            return Optional.empty();
        }

        String searchDepth = (depth != null && depth.equalsIgnoreCase("advanced")) ? "advanced" : "basic";
        String baseUrl = properties.getTavily() != null && properties.getTavily().getBaseUrl() != null 
                ? properties.getTavily().getBaseUrl() 
                : "https://api.tavily.com";
        String searchUrl = baseUrl.endsWith("/") ? baseUrl + "search" : baseUrl + "/search";

        try {
            TavilySearchDto.SearchRequest requestBody = new TavilySearchDto.SearchRequest(
                    apiKey,
                    query,
                    searchDepth,
                    true,
                    5
            );
            String jsonPayload = objectMapper.writeValueAsString(requestBody);

            int timeoutSec = properties.getTavily() != null ? properties.getTavily().getTimeoutSeconds() : 8;
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(searchUrl))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .timeout(Duration.ofSeconds(timeoutSec))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());

            if (response.statusCode() == 200) {
                TavilySearchDto.SearchResponse searchResponse = objectMapper.readValue(
                        response.body(),
                        TavilySearchDto.SearchResponse.class
                );
                return Optional.ofNullable(searchResponse);
            } else {
                log.warn("Tavily API responded with HTTP {}: {}", response.statusCode(), response.body());
                return Optional.empty();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Tavily search request interrupted for query '{}'", query, e);
            return Optional.empty();
        } catch (Exception e) {
            log.warn("Failed to execute Tavily search request for query '{}': {}", query, e.getMessage());
            return Optional.empty();
        }
    }
}
