package dev.anlyzr.research;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.controlplane.AiCallBudgetService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import java.util.concurrent.atomic.AtomicReference;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class BedrockMarketResearchTest {
    private final ObjectMapper json = new ObjectMapper();
    private MockEnvironment env() {
        return new MockEnvironment().withProperty("anlyzr.research.provider", "bedrock")
                .withProperty("anlyzr.research.bedrock.model", "openai.gpt-5.4")
                .withProperty("anlyzr.research.bedrock.region", "us-east-1");
    }
    private static final String RESPONSE = """
        {"status":"completed","usage":{"input_tokens":150,"output_tokens":90},"output":[
          {"type":"web_search_call","status":"completed"},
          {"type":"message","content":[{"type":"output_text","text":"Current market findings.","annotations":[
            {"type":"url_citation","url":"https://example.com/report","title":"Report","start_index":0,"end_index":23}]}]}]}
        """;

    @Test void sendsOneBoundedAwsWebSearchAndParsesOnlyProviderCitations() throws Exception {
        AtomicReference<String> body = new AtomicReference<>();
        BedrockMarketResearchClient client = new BedrockMarketResearchClient(json, env(), (uri, region, request) -> {
            assertThat(uri.toString()).isEqualTo("https://bedrock-mantle.us-east-1.api.aws/openai/v1/responses");
            body.set(request); return RESPONSE;
        });
        var response = client.search("pricing", "Teams", "QA", "Demand").orElseThrow();
        var request = json.readTree(body.get());
        assertThat(request.path("max_tool_calls").asInt()).isEqualTo(1);
        assertThat(request.path("store").asBoolean()).isFalse();
        assertThat(request.path("tools").get(0).path("type").asText()).isEqualTo("web_search");
        assertThat(request.path("tools").get(0).path("external_web_access").asBoolean()).isFalse();
        assertThat(response.results()).hasSize(1);
        assertThat(response.results().get(0).url()).isEqualTo("https://example.com/report");
        assertThat(response.results().get(0).content()).contains("not a source quotation");
        assertThat(response.inputTokens()).isEqualTo(150);
    }

    @Test void refusesModelWrittenUrlsWithoutSearchCitations() {
        String ungrounded = """
          {"status":"completed","usage":{"input_tokens":1,"output_tokens":1},"output":[
          {"type":"message","content":[{"type":"output_text","text":"https://invented.example/report","annotations":[]}]}]}
          """;
        var client = new BedrockMarketResearchClient(json, env(), (u,r,b) -> ungrounded);
        assertThatThrownBy(() -> client.search("q", "t", "i", "f")).hasMessage("AWS web research unavailable");
    }

    @Test void accountsBilledResponsesEvenWhenMissingCitations() {
        var budget = mock(AiCallBudgetService.class);
        when(budget.begin(anyString(), anyString(), anyInt(), anyInt(), anyInt())).thenReturn("attempt");
        var client = new BedrockMarketResearchClient(json, env(), (u,r,b) -> RESPONSE.replace("url_citation", "unknown"));
        client.setBudget(budget);
        assertThatThrownBy(() -> client.search("q", "t", "i", "f")).isInstanceOf(IllegalStateException.class);
        verify(budget).complete("attempt", 150, 90, 1, true);
        verify(budget, never()).fail(anyString());
    }

    @Test void accountsUnknownSpendOnTransportFailureWithoutRetry() {
        var budget = mock(AiCallBudgetService.class);
        when(budget.begin(anyString(), anyString(), anyInt(), anyInt(), anyInt())).thenReturn("attempt");
        var client = new BedrockMarketResearchClient(json, env(), (u,r,b) -> { throw new java.io.IOException("timeout"); });
        client.setBudget(budget);
        assertThatThrownBy(() -> client.search("q", "t", "i", "f")).isInstanceOf(IllegalStateException.class);
        verify(budget).fail("attempt");
        verify(budget, never()).complete(anyString(), anyLong(), anyLong(), anyInt(), anyBoolean());
    }

    @Test void rejectsOversizedInputBeforeNetworkOrBudgetReservation() {
        var budget = mock(AiCallBudgetService.class);
        var client = new BedrockMarketResearchClient(json, env(), (u,r,b) -> { throw new AssertionError("network"); });
        client.setBudget(budget);
        assertThatThrownBy(() -> client.search("a".repeat(12001), "t", "i", "f")).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(budget);
    }

    @Test void rejectsIncompatibleModelAndRegionWithoutNetwork() {
        for (MockEnvironment environment : new MockEnvironment[]{
                env().withProperty("anlyzr.research.bedrock.model", "anthropic.claude"),
                env().withProperty("anlyzr.research.bedrock.region", "eu-central-1")}) {
            var client = new BedrockMarketResearchClient(json, environment, (u,r,b) -> { throw new AssertionError("network"); });
            assertThat(client.isConfigured()).isFalse();
            assertThat(client.search("q", "t", "i", "f")).isEmpty();
        }
    }

    @Test void rejectsMultipleSearchCallsAndIncompleteResponses() {
        var client = new BedrockMarketResearchClient(json, env(), (u,r,b) -> RESPONSE);
        assertThatThrownBy(() -> client.parseResponse("q", RESPONSE.replace("\"type\":\"web_search_call\"", "\"type\":\"web_search_call\"" )
                .replace("{\"type\":\"message\"", "{\"type\":\"web_search_call\"},{\"type\":\"message\"")))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> client.parseResponse("q", RESPONSE.replace("\"status\":\"completed\"", "\"status\":\"incomplete\"")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test void reusesSingletonHttpClientAndCredentialsProviderAndClosesCleanly() {
        var client = new BedrockMarketResearchClient(json, env());
        assertThat(client.getHttpClient()).isNotNull().isSameAs(client.getHttpClient());
        assertThat(client.getCredentialsProvider()).isNotNull().isSameAs(client.getCredentialsProvider());
        assertThatCode(client::close).doesNotThrowAnyException();
    }
}
