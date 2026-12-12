package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import dev.anlyzr.api.project.ProjectDtos.ExperimentDto;

import java.math.BigDecimal;
import java.util.regex.Pattern;

/** Shared by smoke-test launch and pulse evaluation, including older label-only experiments. */
record ConversionThreshold(BigDecimal percent, String label) {
    private static final Pattern NUMBER = Pattern.compile("[0-9]+(?:\\.[0-9]+)?");
    private static final ConversionThreshold DEFAULT = new ConversionThreshold(BigDecimal.TEN, null);

    ConversionThreshold {
        if (label == null || label.isBlank()) {
            label = percent.stripTrailingZeros().toPlainString() + "% CTA conversion";
        }
    }

    static ConversionThreshold fromInput(JsonNode input) {
        if (input == null || input.isNull()) return DEFAULT;
        String label = input.isNumber() ? null : input.asText("").trim();
        if (label != null && label.isEmpty()) {
            throw new McpInvalidParamsException("successThreshold must not be blank");
        }
        BigDecimal value = input.isNumber() ? input.decimalValue() : parseLabel(label);
        if (value == null) {
            throw new McpInvalidParamsException("successThreshold must include a numeric target (e.g. '10% CTA conversion')");
        }
        if (value.signum() <= 0 || value.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new McpInvalidParamsException("successThreshold must be between 0 and 100");
        }
        return new ConversionThreshold(value, label);
    }

    static ConversionThreshold fromExperiment(ExperimentDto experiment) {
        if (experiment == null) return DEFAULT;
        String label = experiment.targetMetricValue();
        var rule = experiment.decisionRule();
        BigDecimal value = rule == null ? null : rule.successThreshold();
        if (value == null && label != null) value = parseLabel(label);
        return new ConversionThreshold(value == null ? DEFAULT.percent : value, label);
    }

    private static BigDecimal parseLabel(String label) {
        var match = NUMBER.matcher(label);
        return match.find() ? new BigDecimal(match.group()) : null;
    }
}
