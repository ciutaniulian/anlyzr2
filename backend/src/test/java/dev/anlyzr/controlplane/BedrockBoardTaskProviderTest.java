package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.*;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BedrockBoardTaskProviderTest {

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void successfullyParsesStructuredResponseAndCalculatesUsage() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);

        String validJson = """
            {
              "summary": "Adversarial critique summary for test",
              "claims": [
                {
                  "key": "c1",
                  "statement": "Customers will pay $50/mo",
                  "category": "pricing",
                  "confidence": 75
                }
              ],
              "evidence": [
                {
                  "claimKey": "c1",
                  "summary": "Public survey report",
                  "dimension": "pricing",
                  "strength": "medium",
                  "sourceTitle": "Survey 2026",
                  "sourceUrl": "https://example.com/survey",
                  "sourceType": "web"
                }
              ],
              "arguments": [
                {
                  "kind": "pro",
                  "statement": "Demand is high",
                  "status": "supported",
                  "evidenceRefs": ["c1"]
                }
              ],
              "criticalAssumptions": [
                "Budget exists in target enterprise"
              ],
              "experiments": [
                {
                  "type": "smoke_test",
                  "hypothesis": "Conversion > 3%",
                  "method": "Landing page",
                  "audience": "Founders",
                  "metricLabel": "Signups",
                  "successCriteria": "> 10 signups"
                }
              ]
            }
            """;

        ConverseResponse response = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText("```json\n" + validJson + "\n```"))
                                .build())
                        .build())
                .usage(TokenUsage.builder()
                        .inputTokens(120)
                        .outputTokens(85)
                        .build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenReturn(response);

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");
        provider.setInputMicrosPerMillion(800_000);   // $0.80 / 1M
        provider.setOutputMicrosPerMillion(4_000_000); // $4.00 / 1M

        var context = new BoardTaskProvider.TaskContext("stress_test_business_model", "No paid ads", 2, 3,
                List.of(new BoardTaskProvider.Conclusion("problem_investigator", 2, "Teams use a free workaround", List.of("Budget not confirmed"))));
        BoardTaskProvider.ProviderResult result = provider.execute("prosecutor", "Cloud monitoring", "DevOps leads", context);
        var request = org.mockito.ArgumentCaptor.forClass(ConverseRequest.class);
        verify(mockClient).converse(request.capture());
        assertThat(request.getValue().messages().getFirst().content().getFirst().text())
                .contains("No paid ads", "Teams use a free workaround", "Budget not confirmed", "unit economics")
                .contains("Role mandate: " + BoardTaskProvider.roleDirective("prosecutor"));

        assertThat(result.result()).isNotNull();
        assertThat(result.result().summary()).isEqualTo("Adversarial critique summary for test");
        assertThat(result.result().claims()).hasSize(1);
        assertThat(result.result().claims().get(0).statement()).isEqualTo("Customers will pay $50/mo");
        assertThat(result.result().evidence()).hasSize(1);
        assertThat(result.result().evidence().get(0).sourceUrl()).isEqualTo("https://example.com/survey");

        assertThat(result.usage().inputTokens()).isEqualTo(120);
        assertThat(result.usage().outputTokens()).isEqualTo(85);
        assertThat(result.usage().latencyMs()).isGreaterThanOrEqualTo(0);
    }

    @Test
    void rateLimitOrInvalidJsonFallsBackToNextConfiguredModel() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);
        AtomicInteger calls = new AtomicInteger(0);

        String validJson = "{\"summary\":\"Valid fallback summary\",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";

        ConverseResponse successResponse = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(validJson))
                                .build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(10).outputTokens(20).build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenAnswer(invocation -> {
            int count = calls.incrementAndGet();
            if (count == 1) {
                throw ThrottlingException.builder().message("Rate limit exceeded").build();
            }
            return successResponse;
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");
        provider.setFallbackModels("fallback-model-1");

        BoardTaskProvider.ProviderResult result = provider.execute("defender", "Security audit tool", "CISO");

        assertThat(result.result().summary()).isEqualTo("Valid fallback summary");
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test
    void rejectsInvalidSummaryAndEmptyEvidenceSource() {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);

        // Blank summary
        String invalidJson = "{\"summary\":\"   \",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";

        ConverseResponse response = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(invalidJson))
                                .build())
                        .build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenReturn(response);

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");

        assertThatThrownBy(() -> provider.execute("judge", "Project", "Customer"))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Result summary is missing or oversized");
    }

    @Test
    void rejectsEvidenceWithNonHttpUrl() {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);

        String badUrlJson = """
            {
              "summary": "Valid summary",
              "claims": [],
              "evidence": [
                {
                  "claimKey": "c1",
                  "summary": "Fabricated citation",
                  "sourceUrl": "ftp://sketchy-site/doc"
                }
              ],
              "arguments": [],
              "criticalAssumptions": [],
              "experiments": []
            }
            """;

        ConverseResponse response = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(badUrlJson))
                                .build())
                        .build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenReturn(response);

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");

        assertThatThrownBy(() -> provider.execute("judge", "Project", "Customer"))
                .isInstanceOf(BoardProviderException.class)
                .hasMessageContaining("Invalid evidence");
    }

    @Test
    void validationExceptionFallsBackToNextConfiguredModel() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);
        AtomicInteger calls = new AtomicInteger(0);

        String validJson = "{\"summary\":\"Valid fallback after validation exception\",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";

        ConverseResponse successResponse = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(validJson))
                                .build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(10).outputTokens(20).build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenAnswer(invocation -> {
            int count = calls.incrementAndGet();
            if (count == 1) {
                throw ValidationException.builder().message("The provided model identifier is invalid.").build();
            }
            return successResponse;
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("invalid-model-id");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("problem_investigator", "Project", "Customer");

        assertThat(result.result().summary()).isEqualTo("Valid fallback after validation exception");
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test
    void providerErrorFallsBackToNextConfiguredModel() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);
        AtomicInteger calls = new AtomicInteger(0);

        String validJson = "{\"summary\":\"Valid fallback after access denied\",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";

        ConverseResponse successResponse = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder()
                                .role(ConversationRole.ASSISTANT)
                                .content(ContentBlock.fromText(validJson))
                                .build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(10).outputTokens(20).build())
                .build();

        when(mockClient.converse(any(ConverseRequest.class))).thenAnswer(invocation -> {
            int count = calls.incrementAndGet();
            if (count == 1) {
                throw (BedrockRuntimeException) BedrockRuntimeException.builder()
                        .message("Model use case details have not been submitted for this account.")
                        .build();
            }
            return successResponse;
        });

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("unauthorized-model");
        provider.setFallbackModels("eu.amazon.nova-lite-v1:0");

        BoardTaskProvider.ProviderResult result = provider.execute("defender", "Project", "Customer");

        assertThat(result.result().summary()).isEqualTo("Valid fallback after access denied");
        assertThat(calls.get()).isEqualTo(2);
    }

    @Test
    void allCandidatesFailingValidationThrowsProviderInvalidRequest() {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);

        when(mockClient.converse(any(ConverseRequest.class)))
                .thenThrow(ValidationException.builder().message("The provided model identifier is invalid.").build());

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");
        provider.setFallbackModels("fallback-1");

        assertThatThrownBy(() -> provider.execute("judge", "Project", "Customer"))
                .isInstanceOf(BoardProviderException.class)
                .hasFieldOrPropertyWithValue("code", "provider_invalid_request");

        verify(mockClient, times(2)).converse(any(ConverseRequest.class));
    }

    @Test
    void cleanJsonTextHandlesMarkdownAndProseVariations() {
        // Raw JSON
        assertThat(BedrockBoardTaskProvider.cleanJsonText("{\"summary\":\"ok\"}"))
                .isEqualTo("{\"summary\":\"ok\"}");

        // Markdown code fence with language tag
        assertThat(BedrockBoardTaskProvider.cleanJsonText("```json\n{\"summary\":\"ok\"}\n```"))
                .isEqualTo("{\"summary\":\"ok\"}");

        // Markdown code fence with capital JSON
        assertThat(BedrockBoardTaskProvider.cleanJsonText("```JSON\n{\"summary\":\"ok\"}\n```"))
                .isEqualTo("{\"summary\":\"ok\"}");

        // Markdown fence with prose before and after
        String proseWithFence = "Here is the structured conclusion:\n```json\n{\"summary\":\"ok\"}\n```\nHope this is helpful.";
        assertThat(BedrockBoardTaskProvider.cleanJsonText(proseWithFence))
                .isEqualTo("{\"summary\":\"ok\"}");

        // No markdown fence but prose surrounding JSON
        String proseWithoutFence = "Analysis summary: {\"summary\":\"ok\"} End of evaluation.";
        assertThat(BedrockBoardTaskProvider.cleanJsonText(proseWithoutFence))
                .isEqualTo("{\"summary\":\"ok\"}");

        // Null, empty, blank
        assertThat(BedrockBoardTaskProvider.cleanJsonText(null)).isEqualTo("");
        assertThat(BedrockBoardTaskProvider.cleanJsonText("")).isEqualTo("");
        assertThat(BedrockBoardTaskProvider.cleanJsonText("   ")).isEqualTo("");
    }

    @Test
    void recordsUsageBeforeInvalidJsonTriggersFallback() throws Exception {
        BedrockRuntimeClient client = mock(BedrockRuntimeClient.class);
        AiCallBudgetService budget = mock(AiCallBudgetService.class);
        when(budget.begin(anyString(), anyString(), anyInt(), anyInt(), anyInt())).thenReturn("one", "two");
        when(client.converse(any(ConverseRequest.class))).thenReturn(
                ConverseResponse.builder().output(ConverseOutput.builder().message(Message.builder()
                        .content(ContentBlock.fromText("bad json")).build()).build())
                        .usage(TokenUsage.builder().inputTokens(20).outputTokens(10).build()).build(),
                ConverseResponse.builder().output(ConverseOutput.builder().message(Message.builder()
                        .content(ContentBlock.fromText("{\"summary\":\"valid\"}")).build()).build())
                        .usage(TokenUsage.builder().inputTokens(30).outputTokens(15).build()).build());
        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, client);
        provider.setBudget(budget);
        provider.setFallbackModels("backup");
        provider.execute("judge", "idea", "customer");
        verify(budget).complete("one", 20, 10, 0, true);
        verify(budget).complete("two", 30, 15, 0, true);
        verify(budget, never()).fail(anyString());
    }

    @Test
    void budgetExhaustionDoesNotCallProviderOrFallback() {
        BedrockRuntimeClient client = mock(BedrockRuntimeClient.class);
        AiCallBudgetService budget = mock(AiCallBudgetService.class);
        when(budget.begin(anyString(), anyString(), anyInt(), anyInt(), anyInt())).thenThrow(
                new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.TOO_MANY_REQUESTS));
        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, client);
        provider.setBudget(budget);
        provider.setFallbackModels("backup");
        assertThatThrownBy(() -> provider.execute("judge", "idea", "customer"))
                .isInstanceOfSatisfying(BoardProviderException.class,
                        e -> assertThat(e.code()).isEqualTo("provider_budget_exhausted"));
        verifyNoInteractions(client);
    }

    @Test
    void outboundPromptIncludesRoleMandateDirective() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);
        String validJson = "{\"summary\":\"Valid critique\",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";
        ConverseResponse response = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder().role(ConversationRole.ASSISTANT).content(ContentBlock.fromText(validJson)).build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(10).outputTokens(10).build())
                .build();
        when(mockClient.converse(any(ConverseRequest.class))).thenReturn(response);

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("primary-model");

        provider.execute("problem_investigator", "Idea", "Customer");
        var request = org.mockito.ArgumentCaptor.forClass(ConverseRequest.class);
        verify(mockClient).converse(request.capture());
        assertThat(request.getValue().messages().getFirst().content().getFirst().text())
                .contains("Role mandate: " + BoardTaskProvider.roleDirective("problem_investigator"));
    }

    @Test
    void outboundPromptConstrainsArgumentKindToAllowedCanonicalValues() throws Exception {
        BedrockRuntimeClient mockClient = mock(BedrockRuntimeClient.class);
        String validJson = "{\"summary\":\"Valid critique\",\"claims\":[],\"evidence\":[],\"arguments\":[],\"criticalAssumptions\":[],\"experiments\":[]}";
        ConverseResponse response = ConverseResponse.builder()
                .output(ConverseOutput.builder()
                        .message(Message.builder().role(ConversationRole.ASSISTANT).content(ContentBlock.fromText(validJson)).build())
                        .build())
                .usage(TokenUsage.builder().inputTokens(10).outputTokens(10).build())
                .build();
        when(mockClient.converse(any(ConverseRequest.class))).thenReturn(response);

        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mockClient);
        provider.setModel("eu.amazon.nova-lite-v1:0");

        provider.execute("prosecutor", "Idea", "Customer");
        var request = org.mockito.ArgumentCaptor.forClass(ConverseRequest.class);
        verify(mockClient).converse(request.capture());
        String outboundPrompt = request.getValue().messages().getFirst().content().getFirst().text();
        assertThat(outboundPrompt)
                .contains("\"arguments\":[{\"kind\":\"attack\" | \"defense\" | \"unknown\" | \"verdict\"")
                .contains("Each item in arguments must use kind strictly equal to \"attack\", \"defense\", \"unknown\", or \"verdict\".");
    }

    @Test
    void rejectsGeographicInferenceProfilePrefixMismatchOnStartupValidation() {
        BedrockBoardTaskProvider provider = new BedrockBoardTaskProvider(json, mock(BedrockRuntimeClient.class));
        provider.setRegion("us-east-1");
        provider.setModel("eu.amazon.nova-lite-v1:0");
        provider.setFallbackModels("us.amazon.nova-micro-v1:0");

        assertThatThrownBy(provider::validateRegionModelAlignment)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("EU inference profile 'eu.amazon.nova-lite-v1:0' cannot be invoked in US region 'us-east-1'");

        provider.setRegion("eu-central-1");
        provider.setModel("eu.amazon.nova-lite-v1:0");
        provider.setFallbackModels("us.amazon.nova-micro-v1:0");

        assertThatThrownBy(provider::validateRegionModelAlignment)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("US inference profile 'us.amazon.nova-micro-v1:0' cannot be invoked in EU region 'eu-central-1'");

        provider.setFallbackModels("eu.amazon.nova-micro-v1:0");
        provider.validateRegionModelAlignment();
    }
}
