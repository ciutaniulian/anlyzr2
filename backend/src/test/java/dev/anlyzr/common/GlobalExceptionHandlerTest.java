package dev.anlyzr.common;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;

class GlobalExceptionHandlerTest {

    private GlobalExceptionHandler handler;

    @BeforeEach
    void setUp() {
        handler = new GlobalExceptionHandler();
    }

    @Test
    @DisplayName("DataIntegrityViolationException returns HTTP 409 Conflict with sanitized ApiError without leaking SQL")
    void handleDataIntegrityViolation_Returns409_SanitizedMessage() {
        // Given an exception containing raw SQL schema details, table names, and sensitive DB errors
        String rawSqlError = "could not execute statement [ERROR: duplicate key value violates unique constraint \"users_email_key\" "
                + "Key (email)=(racer@anlyzr.dev) already exists.] [insert into users (email, id) values (?, ?)]";
        DataIntegrityViolationException ex = new DataIntegrityViolationException(
                "could not execute statement", new RuntimeException(rawSqlError));

        // When
        ResponseEntity<ApiError> response = handler.handleDataIntegrityViolation(ex);

        // Then
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.status()).isEqualTo(409);
        assertThat(body.error()).isEqualTo("Conflict");
        assertThat(body.message()).isEqualTo("Resource already exists or constraint violation");
        assertThat(body.fieldErrors()).isNull();
        assertThat(body.timestamp()).isNotNull();

        // Crucial security assertions: NO schema, table, SQL, or parameter details leaked
        assertThat(body.message())
                .doesNotContain("users")
                .doesNotContain("email")
                .doesNotContain("key")
                .doesNotContain("insert")
                .doesNotContain("duplicate")
                .doesNotContain("racer@anlyzr.dev");
    }

    @Test
    @DisplayName("Unexpected Exception returns HTTP 500 with generic message")
    void handleUnexpected_Returns500_GenericMessage() {
        Exception ex = new RuntimeException("Database connection password secret_pass failed");

        ResponseEntity<ApiError> response = handler.handleUnexpected(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.status()).isEqualTo(500);
        assertThat(body.error()).isEqualTo("Internal Server Error");
        assertThat(body.message()).isEqualTo("An unexpected error occurred");
        assertThat(body.message()).doesNotContain("secret_pass");
    }

    @Test
    @DisplayName("AccessDeniedException returns HTTP 403 Forbidden")
    void handleAccessDenied_Returns403() {
        AccessDeniedException ex = new AccessDeniedException("Access denied");

        ResponseEntity<ApiError> response = handler.handleAccessDenied(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.status()).isEqualTo(403);
        assertThat(body.error()).isEqualTo("Forbidden");
    }

    @Test
    @DisplayName("HttpMessageNotReadableException returns HTTP 400 Bad Request")
    void handleMessageNotReadable_Returns400() {
        HttpMessageNotReadableException ex = new HttpMessageNotReadableException("Malformed JSON");

        ResponseEntity<ApiError> response = handler.handleMessageNotReadable(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.status()).isEqualTo(400);
        assertThat(body.error()).isEqualTo("Bad Request");
        assertThat(body.message()).isEqualTo("Invalid request body");
    }

    @Test
    @DisplayName("ResponseStatusException returns matching status code and reason")
    void handleResponseStatus_ReturnsMappedStatus() {
        ResponseStatusException ex = new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");

        ResponseEntity<ApiError> response = handler.handleResponseStatus(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        ApiError body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.status()).isEqualTo(409);
        assertThat(body.error()).isEqualTo("Email already registered");
    }

    @Test
    @DisplayName("ResponseStatusException forwards custom headers such as Retry-After")
    void handleResponseStatus_ForwardsHeaders() {
        org.springframework.http.HttpHeaders headers = new org.springframework.http.HttpHeaders();
        headers.set("Retry-After", "42");
        ResponseStatusException ex = new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Rate limit exceeded") {
            @Override
            public org.springframework.http.HttpHeaders getHeaders() {
                return headers;
            }
        };

        ResponseEntity<ApiError> response = handler.handleResponseStatus(ex);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(response.getHeaders().getFirst("Retry-After")).isEqualTo("42");
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().status()).isEqualTo(429);
    }

    @Test
    @DisplayName("5xx responses increment Http5xx metric while 4xx responses do not")
    void incrementsHttp5xxMetricOnlyOnServerErrors() {
        io.micrometer.core.instrument.simple.SimpleMeterRegistry registry =
                new io.micrometer.core.instrument.simple.SimpleMeterRegistry();
        dev.anlyzr.observability.OperationalMetricsService metrics =
                new dev.anlyzr.observability.OperationalMetricsService(registry);
        GlobalExceptionHandler meteredHandler = new GlobalExceptionHandler(metrics);

        meteredHandler.handleResponseStatus(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Bad input"));
        assertThat(registry.get("Http5xx").counter().count()).isEqualTo(0.0);

        meteredHandler.handleResponseStatus(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Down"));
        assertThat(registry.get("Http5xx").counter().count()).isEqualTo(1.0);

        meteredHandler.handleUnexpected(new RuntimeException("Boom"));
        assertThat(registry.get("Http5xx").counter().count()).isEqualTo(2.0);
    }
}
