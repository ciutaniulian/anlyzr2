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
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** OpenAI-compatible provider with bounded failover and strict untrusted-output validation. */
@Component
@ConditionalOnProperty(name = "anlyzr.board.provider", havingValue = "openai")
public class OpenAiBoardTaskProvider implements BoardTaskProvider {
    private static final int MAX_SUMMARY_CHARS = 12_000;
    private static final int MAX_ITEMS_PER_SECTION = 50;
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
        for (String candidate : candidates()) {
            try { return executeWithModel(candidate, role, idea, targetCustomer, context); }
            catch (BoardProviderException failure) { last = failure; if (!retryable(failure.code())) break; }
        }
        throw last == null ? new BoardProviderException("provider_unavailable", "No provider model is configured") : last;
    }

    private ProviderResult executeWithModel(String candidate, String role, String idea, String targetCustomer, TaskContext context) throws BoardProviderException {
        String prompt = "You are the " + role + " on an adversarial business-validation board. Return only JSON matching this shape: {summary:string,claims:[{key:string,statement:string,category:string,confidence:number}],evidence:[{claimKey:string,summary:string,dimension:string,strength:string,sourceTitle:string,sourceUrl:string,sourceType:string}],arguments:[{kind:string,statement:string,status:string,evidenceRefs:[string]}],criticalAssumptions:[string],experiments:[{type:string,hypothesis:string,method:string,audience:string,metricLabel:string,successCriteria:string}]}. Evidence without a real URL must have empty source fields and is only AI candidate inference. Do not invent citations. Idea: " + idea + ". Target customer: " + targetCustomer + context.prompt(json);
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
            validate(result);
            long in = root.path("usage").path("prompt_tokens").asLong(); long out = root.path("usage").path("completion_tokens").asLong();
            return new ProviderResult(result, new ValidationBoardService.Usage(in, out, 0));
        } catch (BoardProviderException e) { throw e; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new BoardProviderException("worker_interrupted", "Provider call interrupted"); }
        catch (java.net.http.HttpTimeoutException e) { throw new BoardProviderException("provider_timeout", "Provider call timed out"); }
        catch (Exception e) { throw new BoardProviderException("provider_invalid_response", e.getMessage() == null ? "Provider response could not be parsed" : e.getMessage()); }
    }

    private List<String> candidates() { List<String> values = new ArrayList<>(); values.add(model); for (String value : fallbackModels.split(",")) if (!value.isBlank() && !values.contains(value.trim())) values.add(value.trim()); return values; }
    private static boolean retryable(String code) { return "rate_limited".equals(code) || "provider_unavailable".equals(code) || "provider_timeout".equals(code) || "provider_invalid_response".equals(code); }
    private static void validate(ValidationBoardService.Result result) throws BoardProviderException {
        if (result == null || result.summary() == null || result.summary().isBlank() || result.summary().length() > MAX_SUMMARY_CHARS) throw new BoardProviderException("provider_invalid_response", "Result summary is missing or oversized");
        if (tooMany(result.claims()) || tooMany(result.evidence()) || tooMany(result.arguments()) || tooMany(result.criticalAssumptions()) || tooMany(result.experiments())) throw new BoardProviderException("provider_invalid_response", "Result has too many structured items");
        if (result.claims() != null) for (var claim : result.claims()) if (claim.key() == null || claim.key().isBlank() || claim.statement() == null || claim.statement().isBlank() || claim.confidence() < 0 || claim.confidence() > 100) throw new BoardProviderException("provider_invalid_response", "Invalid claim");
        if (result.evidence() != null) for (var evidence : result.evidence()) if (evidence.claimKey() == null || evidence.claimKey().isBlank() || evidence.summary() == null || evidence.summary().isBlank() || (evidence.sourceUrl() != null && !evidence.sourceUrl().isBlank() && !(evidence.sourceUrl().startsWith("https://") || evidence.sourceUrl().startsWith("http://")))) throw new BoardProviderException("provider_invalid_response", "Invalid evidence");
    }
    private static boolean tooMany(List<?> values) { return values != null && values.size() > MAX_ITEMS_PER_SECTION; }
}
