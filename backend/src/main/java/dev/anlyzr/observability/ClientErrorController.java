package dev.anlyzr.observability;

import dev.anlyzr.config.RequestCorrelationFilter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.regex.Pattern;

/**
 * Ingests client-side crash reports from the React frontend without third-party error vendors.
 */
@RestController
@RequestMapping("/api/client-errors")
public class ClientErrorController {

    private static final Logger log = LoggerFactory.getLogger(ClientErrorController.class);

    private static final Pattern BEARER_TOKEN_PATTERN =
            Pattern.compile("(?i)Bearer\\s+[A-Za-z0-9\\-._~+/]+=*");
    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern QUERY_SECRET_PATTERN =
            Pattern.compile("(?i)([?&](?:token|access_token|refresh_token|code|secret|password|key|api_key|apikey|auth|session|jwt)=)[^&\\s#\"']+");

    private final OperationalMetricsService metrics;

    @Autowired
    public ClientErrorController(@Autowired(required = false) OperationalMetricsService metrics) {
        this.metrics = metrics;
    }

    public record ClientErrorRequest(
            @Size(max = 500, message = "Route must be at most 500 characters") String route,
            @NotBlank(message = "Message is required")
            @Size(max = 500, message = "Message must be at most 500 characters") String message,
            @Size(max = 2000, message = "Stack must be at most 2000 characters") String stack,
            @Size(max = 1000, message = "Component stack must be at most 1000 characters") String componentStack
    ) {}

    @PostMapping
    public ResponseEntity<Void> reportClientError(@Valid @RequestBody ClientErrorRequest request) {
        String requestId = MDC.get(RequestCorrelationFilter.MDC_KEY);
        log.error("Frontend client error requestId={} route={} message={} stack={} componentStack={}",
                requestId,
                scrubPii(request.route()),
                scrubPii(request.message()),
                scrubPii(request.stack()),
                scrubPii(request.componentStack()));
        if (metrics != null) {
            metrics.recordFrontendError();
        }
        return ResponseEntity.noContent().build();
    }

    static String scrubPii(String input) {
        if (input == null || input.isBlank()) {
            return "";
        }
        String scrubbed = BEARER_TOKEN_PATTERN.matcher(input).replaceAll("Bearer [REDACTED]");
        scrubbed = EMAIL_PATTERN.matcher(scrubbed).replaceAll("[REDACTED_EMAIL]");
        scrubbed = QUERY_SECRET_PATTERN.matcher(scrubbed).replaceAll("$1[REDACTED]");
        return scrubbed.replace("\r\n", " \\n ").replace("\n", " \\n ").replace("\r", " ");
    }
}
