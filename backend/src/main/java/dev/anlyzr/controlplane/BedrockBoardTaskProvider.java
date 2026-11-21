package dev.anlyzr.controlplane;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.core.retry.RetryPolicy;
import org.springframework.web.server.ResponseStatusException;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.*;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/**
 * Amazon Bedrock provider for validation board tasks.
 * Delivers structured adversarial critiques using foundation models (e.g. Claude 3.5 Haiku, Nova Lite)
 * with strict untrusted-output validation and precise token accounting.
 */
@Component
@ConditionalOnProperty(name = "anlyzr.board.provider", havingValue = "bedrock")
public class BedrockBoardTaskProvider implements BoardTaskProvider {

    private static final Logger log = LoggerFactory.getLogger(BedrockBoardTaskProvider.class);



    @Autowired(required = false)
    private AiCallBudgetService budget;

    void setBudget(AiCallBudgetService budget) { this.budget = budget; }

    private final ObjectMapper json;
    private final BedrockRuntimeClient bedrockClient;
    private final boolean ownsBedrockClient;

    @Value("${anlyzr.board.bedrock.model:eu.amazon.nova-lite-v1:0}")
    private String model = "eu.amazon.nova-lite-v1:0";

    @Value("${anlyzr.board.bedrock.fallback-models:eu.amazon.nova-micro-v1:0}")
    private String fallbackModels = "eu.amazon.nova-micro-v1:0";

    @Value("${anlyzr.board.bedrock.region:eu-central-1}")
    private String region = "eu-central-1";

    @Value("${anlyzr.board.bedrock.max-tokens:4096}")
    private int maxTokens = 4096;

    @Value("${anlyzr.board.bedrock.temperature:0.2}")
    private float temperature = 0.2f;

    @Value("${anlyzr.board.bedrock.max-response-bytes:100000}")
    private int maxResponseBytes = 100000;

    @Value("${anlyzr.board.cost.input-micros-per-million:60000}")
    private long inputMicrosPerMillion = 60000; // Default $0.06/1M (Nova Lite)

    @Value("${anlyzr.board.cost.output-micros-per-million:240000}")
    private long outputMicrosPerMillion = 240000; // Default $0.24/1M (Nova Lite)

    @Autowired
    public BedrockBoardTaskProvider(
            ObjectMapper json,
            @Value("${anlyzr.board.bedrock.region:eu-central-1}") String region
    ) {
        this(json, BedrockRuntimeClient.builder()
                .region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.create())
                .overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(90))
                        .apiCallAttemptTimeout(Duration.ofSeconds(45))
                        .retryPolicy(RetryPolicy.builder(software.amazon.awssdk.core.retry.RetryMode.ADAPTIVE).numRetries(1).build()))
                .build(), true);
        this.region = region;
    }

    // Testing / custom client constructor
    public BedrockBoardTaskProvider(ObjectMapper json, BedrockRuntimeClient bedrockClient) {
        this(json, bedrockClient, false);
    }

    private BedrockBoardTaskProvider(ObjectMapper json, BedrockRuntimeClient bedrockClient, boolean ownsBedrockClient) {
        this.json = json;
        this.bedrockClient = bedrockClient;
        this.ownsBedrockClient = ownsBedrockClient;
    }

    @jakarta.annotation.PreDestroy
    public void close() {
        if (ownsBedrockClient && bedrockClient != null) {
            bedrockClient.close();
        }
    }

    public void setModel(String model) {
        this.model = model;
    }

    public void setFallbackModels(String fallbackModels) {
        this.fallbackModels = fallbackModels;
    }

    public void setRegion(String region) {
        this.region = region;
    }

    @jakarta.annotation.PostConstruct
    public void validateRegionModelAlignment() {
        List<String> candidates = BoardTaskProvider.parseCandidates(model, fallbackModels);
        validateInferenceProfileRegion(region, candidates);
    }

    public static void validateInferenceProfileRegion(String configuredRegion, List<String> candidates) {
        if (configuredRegion == null || configuredRegion.isBlank() || candidates == null) {
            return;
        }
        String normalizedRegion = configuredRegion.trim().toLowerCase(java.util.Locale.ROOT);
        for (String candidate : candidates) {
            if (candidate == null || candidate.isBlank()) {
                continue;
            }
            String normalizedModel = candidate.trim().toLowerCase(java.util.Locale.ROOT);
            if (normalizedRegion.startsWith("us-") && normalizedModel.startsWith("eu.")) {
                throw new IllegalStateException(
                        "Bedrock geographic inference-profile prefix mismatch: EU inference profile '"
                                + candidate.trim() + "' cannot be invoked in US region '" + configuredRegion.trim() + "'");
            }
            if (normalizedRegion.startsWith("eu-") && normalizedModel.startsWith("us.")) {
                throw new IllegalStateException(
                        "Bedrock geographic inference-profile prefix mismatch: US inference profile '"
                                + candidate.trim() + "' cannot be invoked in EU region '" + configuredRegion.trim() + "'");
            }
        }
    }

    public void setMaxResponseBytes(int maxResponseBytes) {
        this.maxResponseBytes = maxResponseBytes;
    }

    public void setInputMicrosPerMillion(long inputMicrosPerMillion) {
        this.inputMicrosPerMillion = inputMicrosPerMillion;
    }

    public void setOutputMicrosPerMillion(long outputMicrosPerMillion) {
        this.outputMicrosPerMillion = outputMicrosPerMillion;
    }

    @Override
    public ProviderResult execute(String role, String idea, String targetCustomer, TaskContext context) throws BoardProviderException {
        List<String> modelCandidates = BoardTaskProvider.parseCandidates(model, fallbackModels);
        if (modelCandidates.isEmpty()) {
            throw new BoardProviderException("provider_unavailable", "No Bedrock model configured");
        }

        BoardProviderException lastException = null;
        for (String candidate : modelCandidates) {
            try {
                return executeWithModel(candidate, role, idea, targetCustomer, context);
            } catch (BoardProviderException ex) {
                lastException = ex;
                log.warn("Bedrock execution failed for candidate model '{}': {} ({})",
                        candidate, ex.getMessage(), ex.code());
                if (!BoardTaskProvider.isCandidateRetryable(ex.code())) {
                    break;
                }
            }
        }

        throw lastException != null ? lastException :
                new BoardProviderException("provider_unavailable", "All Bedrock candidate models failed");
    }

    private ProviderResult executeWithModel(String candidateModel, String role, String idea, String targetCustomer, TaskContext context)
            throws BoardProviderException {
        String prompt = BoardTaskProvider.buildPrompt(role, idea, targetCustomer, context, json);

        String attemptId = null;
        boolean accounted = false;
        try {
            int maxInputChars = 30000;
            if (prompt.length() > maxInputChars || maxTokens < 1 || maxTokens > 8192)
                throw new BoardProviderException("provider_invalid_request", "Board prompt or output exceeds configured bounds");
            if (budget != null) attemptId = budget.begin("bedrock-board", candidateModel, prompt.length(), maxTokens, 0);
            ConverseRequest request = ConverseRequest.builder()
                    .modelId(candidateModel)
                    .system(SystemContentBlock.builder()
                            .text("Return product-safe structured conclusions only. You must return valid JSON matching the exact schema without additional conversational prose.")
                            .build())
                    .messages(Message.builder()
                            .role(ConversationRole.USER)
                            .content(ContentBlock.fromText(prompt))
                            .build())
                    .inferenceConfig(InferenceConfiguration.builder()
                            .maxTokens(maxTokens)
                            .temperature(temperature)
                            .build())
                    .build();

            long startMs = System.currentTimeMillis();
            ConverseResponse response = bedrockClient.converse(request);
            long latencyMs = System.currentTimeMillis() - startMs;
            if (budget != null) {
                TokenUsage rawUsage = response == null ? null : response.usage();
                budget.complete(attemptId, rawUsage == null || rawUsage.inputTokens() == null ? 0 : rawUsage.inputTokens(),
                        rawUsage == null || rawUsage.outputTokens() == null ? 0 : rawUsage.outputTokens(), 0,
                        rawUsage != null && rawUsage.inputTokens() != null && rawUsage.outputTokens() != null);
            }
            accounted = true;

            if (response == null || response.output() == null || response.output().message() == null) {
                throw new BoardProviderException("provider_invalid_response", "Bedrock response has no output message");
            }

            StringBuilder contentBuilder = new StringBuilder();
            for (ContentBlock block : response.output().message().content()) {
                if (block.text() != null) {
                    contentBuilder.append(block.text());
                }
            }

            String rawContent = contentBuilder.toString();
            if (rawContent.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > maxResponseBytes) {
                throw new BoardProviderException("provider_invalid_response", "Bedrock response exceeds configured size limit");
            }

            String cleanContent = cleanJsonText(rawContent);
            if (cleanContent.isBlank()) {
                throw new BoardProviderException("provider_invalid_response", "Bedrock response has no structured content");
            }

            ValidationBoardService.Result result = json.readValue(cleanContent, ValidationBoardService.Result.class);
            BoardTaskProvider.validateResult(result);

            long inTokens = 0;
            long outTokens = 0;
            if (response.usage() != null) {
                if (response.usage().inputTokens() != null) inTokens = response.usage().inputTokens();
                if (response.usage().outputTokens() != null) outTokens = response.usage().outputTokens();
            }

            ValidationBoardService.Usage usage = new ValidationBoardService.Usage(inTokens, outTokens, latencyMs);

            return new ProviderResult(result, usage);

        } catch (ResponseStatusException e) {
            throw new BoardProviderException("provider_budget_exhausted", "AI call limit reached");
        } catch (ThrottlingException e) {
            throw new BoardProviderException("rate_limited", "Bedrock rate limit throttled: " + e.getMessage());
        } catch (ModelNotReadyException e) {
            throw new BoardProviderException("provider_unavailable", "Bedrock model is not ready: " + e.getMessage());
        } catch (ValidationException e) {
            throw new BoardProviderException("provider_invalid_request", "Bedrock request validation failed: " + e.getMessage());
        } catch (InternalServerException e) {
            throw new BoardProviderException("provider_unavailable", "Bedrock internal server error: " + e.getMessage());
        } catch (BedrockRuntimeException e) {
            throw new BoardProviderException("provider_error", "Bedrock runtime exception: " + e.getMessage());
        } catch (BoardProviderException e) {
            throw e;
        } catch (Exception e) {
            throw new BoardProviderException("provider_invalid_response",
                    "Bedrock response could not be parsed");
        } finally {
            if (!accounted && budget != null && attemptId != null) budget.fail(attemptId);
        }
    }

    static String cleanJsonText(String text) {
        if (text == null) return "";
        String trimmed = text.trim();
        if (trimmed.isEmpty()) return "";

        int fenceStart = trimmed.indexOf("```");
        if (fenceStart >= 0) {
            int contentStart = fenceStart + 3;
            if (trimmed.regionMatches(true, contentStart, "json", 0, 4)) {
                contentStart += 4;
            }
            int fenceEnd = trimmed.indexOf("```", contentStart);
            if (fenceEnd > contentStart) {
                String inside = trimmed.substring(contentStart, fenceEnd).trim();
                int firstBrace = inside.indexOf('{');
                int lastBrace = inside.lastIndexOf('}');
                if (firstBrace >= 0 && lastBrace > firstBrace) {
                    return inside.substring(firstBrace, lastBrace + 1).trim();
                }
                return inside;
            }
        }

        int firstBrace = trimmed.indexOf('{');
        int lastBrace = trimmed.lastIndexOf('}');
        if (firstBrace >= 0 && lastBrace > firstBrace) {
            return trimmed.substring(firstBrace, lastBrace + 1).trim();
        }

        return trimmed;
    }

}
