package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/** OpenAI-compatible provider with bounded failover and strict untrusted-output validation. */
@Component
@ConditionalOnProperty(name = "anlyzr.board.provider", havingValue = "openai")
public class OpenAiBoardTaskProvider implements BoardTaskProvider {
    private final ObjectMapper json;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    @Value("${anlyzr.board.openai.api-key:}") private String apiKey;
    @Value("${anlyzr.board.openai.base-url:https://api.openai.com/v1/chat/completions}") private String baseUrl;
    @Value("${anlyzr.board.openai.model:gpt-4o-mini}") private String model;
    @Value("${anlyzr.board.openai.fallback-models:}") private String fallbackModels;
    @Value("${anlyzr.board.openai.max-response-bytes:100000}") private int maxResponseBytes;

    public OpenAiBoardTaskProvider(ObjectMapper json) { this.json = json; }

    @Override public ProviderResult execute(String role, String idea, String targetCustomer, TaskContext context) throws BoardProviderException {
        if (apiKey.isBlank()) throw new BoardProviderException("provider_unconfigured", "OpenAI provider selected but ANLYZR_BOARD_OPENAI_API_KEY is empty");
        BoardProviderException last = null;
        for (String candidate : BoardTaskProvider.parseCandidates(model, fallbackModels)) {
            try { return executeWithModel(candidate, role, idea, targetCustomer, context); }
            catch (BoardProviderException failure) { last = failure; if (!BoardTaskProvider.isRetryable(failure.code())) break; }
        }
        throw last == null ? new BoardProviderException("provider_unavailable", "No provider model is configured") : last;
    }

    private ProviderResult executeWithModel(String candidate, String role, String idea, String targetCustomer, TaskContext context) throws BoardProviderException {
        String prompt = BoardTaskProvider.buildPrompt(role, idea, targetCustomer, context, json);
        if (prompt.length() > 30000) throw new BoardProviderException("provider_invalid_request", "Board prompt exceeds configured bounds");
        try {
            String request = json.writeValueAsString(Map.of("model", candidate, "temperature", 0.2, "response_format", Map.of("type", "json_object"), "messages", new Object[]{Map.of("role", "system", "content", "Return product-safe structured conclusions only."), Map.of("role", "user", "content", prompt)}));
            HttpRequest http = HttpRequest.newBuilder(URI.create(baseUrl)).timeout(Duration.ofSeconds(90)).header("Authorization", "Bearer " + apiKey).header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(request)).build();
            HttpResponse<byte[]> response = client.send(http, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() == 429) throw new BoardProviderException("rate_limited", "Provider rate limit");
            if (response.statusCode() >= 500) throw new BoardProviderException("provider_unavailable", "Provider returned HTTP " + response.statusCode());
            if (response.statusCode() / 100 != 2) throw new BoardProviderException("provider_error", "Provider returned HTTP " + response.statusCode());
            if (response.body().length > maxResponseBytes) throw new BoardProviderException("provider_invalid_response", "Provider response exceeds configured size limit");
            JsonNode root = json.readTree(response.body());
            String content = root.at("/choices/0/message/content").asText();
            if (content.isBlank()) throw new BoardProviderException("provider_invalid_response", "Provider response has no structured content");
            ValidationBoardService.Result result = json.readValue(content, ValidationBoardService.Result.class);
            BoardTaskProvider.validateResult(result);
            long in = root.path("usage").path("prompt_tokens").asLong(); long out = root.path("usage").path("completion_tokens").asLong();
            return new ProviderResult(result, new ValidationBoardService.Usage(in, out, 0));
        } catch (BoardProviderException e) { throw e; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new BoardProviderException("worker_interrupted", "Provider call interrupted"); }
        catch (java.net.http.HttpTimeoutException e) { throw new BoardProviderException("provider_timeout", "Provider call timed out"); }
        catch (Exception e) { throw new BoardProviderException("provider_invalid_response", e.getMessage() == null ? "Provider response could not be parsed" : e.getMessage()); }
    }
}
