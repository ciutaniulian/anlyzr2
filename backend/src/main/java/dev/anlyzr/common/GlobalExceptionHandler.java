package dev.anlyzr.common;

import dev.anlyzr.config.RequestCorrelationFilter;
import dev.anlyzr.observability.OperationalMetricsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    private final OperationalMetricsService metrics;

    public GlobalExceptionHandler() {
        this(null);
    }

    @Autowired
    public GlobalExceptionHandler(@Autowired(required = false) OperationalMetricsService metrics) {
        this.metrics = metrics;
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex) {
        List<String> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(FieldError::getDefaultMessage)
                .toList();
        return ResponseEntity.badRequest()
                .body(ApiError.withFieldErrors(400, "Validation Failed", "Request validation failed", errors));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiError> handleConstraintViolation(ConstraintViolationException ex) {
        return ResponseEntity.badRequest()
                .body(ApiError.of(400, "Validation Failed", ex.getMessage()));
    }

    public ResponseEntity<ApiError> handleResponseStatus(ResponseStatusException ex) {
        return handleResponseStatus(ex, null);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ApiError> handleResponseStatus(ResponseStatusException ex, HttpServletRequest request) {
        if (ex.getStatusCode().is5xxServerError()) {
            record5xx("ResponseStatusException", ex.getStatusCode().value(), resolvePath(request), ex);
        }
        return ResponseEntity.status(ex.getStatusCode())
                .headers(ex.getHeaders())
                .body(ApiError.of(ex.getStatusCode().value(), ex.getReason() != null ? ex.getReason() : "Error",
                        ex.getMessage().contains(":") ? ex.getMessage().substring(ex.getMessage().indexOf(':') + 2) : ex.getMessage()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiError> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ApiError.of(403, "Forbidden", "You do not have permission to perform this action"));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiError> handleMessageNotReadable(HttpMessageNotReadableException ex) {
        return ResponseEntity.badRequest()
                .body(ApiError.of(400, "Bad Request", "Invalid request body"));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ApiError> handleDataIntegrityViolation(DataIntegrityViolationException ex) {
        String rootCause = ex.getMostSpecificCause() != null ? ex.getMostSpecificCause().getMessage() : ex.getMessage();
        log.warn("Database constraint violation: {}", rootCause);
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(ApiError.of(409, "Conflict", "Resource already exists or constraint violation"));
    }

    public ResponseEntity<ApiError> handleUnexpected(Exception ex) {
        return handleUnexpected(ex, null);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleUnexpected(Exception ex, HttpServletRequest request) {
        record5xx("Unhandled exception", HttpStatus.INTERNAL_SERVER_ERROR.value(), resolvePath(request), ex);
        return ResponseEntity.internalServerError()
                .body(ApiError.of(500, "Internal Server Error", "An unexpected error occurred"));
    }

    private void record5xx(String kind, int status, String path, Throwable ex) {
        String requestId = MDC.get(RequestCorrelationFilter.MDC_KEY);
        log.error("{} status={} path={} requestId={}", kind, status, path, requestId, ex);
        if (metrics != null) {
            metrics.recordHttp5xx();
        }
    }

    private static String resolvePath(HttpServletRequest request) {
        if (request != null) {
            return request.getRequestURI();
        }
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            return attrs.getRequest().getRequestURI();
        }
        return "unknown";
    }
}
