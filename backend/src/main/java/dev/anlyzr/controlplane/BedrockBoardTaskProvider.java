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
    private static final int MAX_SUMMARY_CHARS = 12_000;
    private static final int MAX_ITEMS_PER_SECTION = 50;

    @Autowired(required = false)
    private AiCallBudgetService budget;

    void setBudget(AiCallBudgetService budget) { this.budget = budget; }

    private final ObjectMapper json;
    private final BedrockRuntimeClient bedrockClient;

    @Value("${anlyzr.board.bedrock.model:us.anthropic.claude-3-5-haiku-20241022-v1:0}")
    private String model = "us.anthropic.claude-3-5-haiku-20241022-v1:0";

    @Value("${anlyzr.board.bedrock.fallback-models:}")
    private String fallbackModels = "";

    @Value("${anlyzr.board.bedrock.region:us-east-1}")
    private String region = "us-east-1";

    @Value("${anlyzr.board.bedrock.max-tokens:4096}")
    private int maxTokens = 4096;

    @Value("${anlyzr.board.bedrock.temperature:0.2}")
    private float temperature = 0.2f;

    @Value("${anlyzr.board.bedrock.max-response-bytes:100000}")
    private int maxResponseBytes = 100000;

    @Value("${anlyzr.board.cost.input-micros-per-million:800000}")
    private long inputMicrosPerMillion = 800000; // Default $0.80/1M (Claude 3.5 Haiku)

    @Value("${anlyzr.board.cost.output-micros-per-million:4000000}")
    private long outputMicrosPerMillion = 4000000; // Default $4.00/1M (Claude 3.5 Haiku)

    @Autowired
    public BedrockBoardTaskProvider(
            ObjectMapper json,
            @Value("${anlyzr.board.bedrock.region:us-east-1}") String region
    ) {
        this(json, BedrockRuntimeClient.builder()
                .region(Region.of(region))
                .credentialsProvider(DefaultCredentialsProvider.create())
                .overrideConfiguration(c -> c.apiCallTimeout(Duration.ofSeconds(120)).retryPolicy(RetryPolicy.none()))
                .build());
        this.region = region;
    }

    // Testing / custom client constructor
    public BedrockBoardTaskProvider(ObjectMapper json, BedrockRuntimeClient bedrockClient) {
        this.json = json;
        this.bedrockClient = bedrockClient;
    }

    public void setModel(String model) {
        this.model = model;
    }

    public void setFallbackModels(String fallbackModels) {
        this.fallbackModels = fallbackModels;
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
        List<String> modelCandidates = candidates();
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
                if (!retryable(ex.code())) {
                    break;
                }
            }
        }

        throw lastException != null ? lastException :
                new BoardProviderException("provider_unavailable", "All Bedrock candidate models failed");
    }

    private ProviderResult executeWithModel(String candidateModel, String role, String idea, String targetCustomer, TaskContext context)
            throws BoardProviderException {
        String prompt = "You are the " + role + " on an adversarial business-validation board. Return only JSON matching this shape: " +
                "{\"summary\":string,\"claims\":[{\"key\":string,\"statement\":string,\"category\":string,\"confidence\":number}]," +
                "\"evidence\":[{\"claimKey\":string,\"summary\":string,\"dimension\":string,\"strength\":string,\"sourceTitle\":string,\"sourceUrl\":string,\"sourceType\":string}]," +
                "\"arguments\":[{\"kind\":string,\"statement\":string,\"status\":string,\"evidenceRefs\":[string]}]," +
                "\"criticalAssumptions\":[string]," +
                "\"experiments\":[{\"type\":string,\"hypothesis\":string,\"method\":string,\"audience\":string,\"metricLabel\":string,\"successCriteria\":string}]}. " +
                "Evidence without a real URL must have empty source fields and is only AI candidate inference. Do not invent citations. " +
                "Idea: " + idea + ". Target customer: " + targetCustomer + context.prompt(json);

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
            validate(result);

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
        if (trimmed.startsWith("```json")) {
            trimmed = trimmed.substring(7);
        } else if (trimmed.startsWith("```")) {
            trimmed = trimmed.substring(3);
        }
        if (trimmed.endsWith("```")) {
            trimmed = trimmed.substring(0, trimmed.length() - 3);
        }
        return trimmed.trim();
    }

    private List<String> candidates() {
        List<String> values = new ArrayList<>();
        if (model != null && !model.isBlank()) {
            values.add(model.trim());
        }
        if (fallbackModels != null && !fallbackModels.isBlank()) {
            for (String value : fallbackModels.split(",")) {
                String clean = value.trim();
                if (!clean.isBlank() && !values.contains(clean)) {
                    values.add(clean);
                }
            }
        }
        return values;
    }

    private static boolean retryable(String code) {
        return "rate_limited".equals(code) ||
                "provider_unavailable".equals(code) ||
                "provider_timeout".equals(code) ||
                "provider_invalid_response".equals(code);
    }

    private static void validate(ValidationBoardService.Result result) throws BoardProviderException {
        if (result == null || result.summary() == null || result.summary().isBlank() || result.summary().length() > MAX_SUMMARY_CHARS) {
            throw new BoardProviderException("provider_invalid_response", "Result summary is missing or oversized");
        }
        if (tooMany(result.claims()) || tooMany(result.evidence()) || tooMany(result.arguments()) ||
                tooMany(result.criticalAssumptions()) || tooMany(result.experiments())) {
            throw new BoardProviderException("provider_invalid_response", "Result has too many structured items");
        }
        if (result.claims() != null) {
            for (var claim : result.claims()) {
                if (claim.key() == null || claim.key().isBlank() ||
                        claim.statement() == null || claim.statement().isBlank() ||
                        claim.confidence() < 0 || claim.confidence() > 100) {
                    throw new BoardProviderException("provider_invalid_response", "Invalid claim");
                }
            }
        }
        if (result.evidence() != null) {
            for (var evidence : result.evidence()) {
                if (evidence.claimKey() == null || evidence.claimKey().isBlank() ||
                        evidence.summary() == null || evidence.summary().isBlank() ||
                        (evidence.sourceUrl() != null && !evidence.sourceUrl().isBlank() &&
                                !(evidence.sourceUrl().startsWith("https://") || evidence.sourceUrl().startsWith("http://")))) {
                    throw new BoardProviderException("provider_invalid_response", "Invalid evidence");
                }
            }
        }
    }

    private static boolean tooMany(List<?> values) {
        return values != null && values.size() > MAX_ITEMS_PER_SECTION;
    }
}
