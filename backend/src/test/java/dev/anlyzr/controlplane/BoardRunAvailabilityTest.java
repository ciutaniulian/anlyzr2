package dev.anlyzr.controlplane;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BoardRunAvailabilityTest {
    @Test
    void productionRejectsStartsWithoutAConfiguredWorkerAndProvider() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        BoardRunAvailability availability = new BoardRunAvailability(environment);

        assertThatThrownBy(availability::requireReady)
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));

        environment.setProperty("anlyzr.board.provider", "openai");
        environment.setProperty("anlyzr.board.openai.api-key", "configured-key");
        assertThatThrownBy(availability::requireReady)
                .isInstanceOf(ResponseStatusException.class);

        environment.setProperty("anlyzr.board.worker.enabled", "true");
        assertThatCode(availability::requireReady).doesNotThrowAnyException();
    }

    @Test
    void awsTestAcceptsBedrockProviderWhenWorkerEnabled() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("aws-test");
        environment.setProperty("anlyzr.board.provider", "bedrock");
        environment.setProperty("anlyzr.board.worker.enabled", "true");
        BoardRunAvailability availability = new BoardRunAvailability(environment);

        assertThatCode(availability::requireReady).doesNotThrowAnyException();
    }

    @Test
    void pauseFlagRejectsStartsRegardlessOfProfile() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");
        environment.setProperty("anlyzr.board.limits.paused", "true");
        BoardRunAvailability availability = new BoardRunAvailability(environment);

        assertThatThrownBy(availability::requireReady)
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE));
    }

    @Test
    void developmentCanPersistQueuedRunsWhileWorkerIsPaused() {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("dev");
        assertThatCode(new BoardRunAvailability(environment)::requireReady).doesNotThrowAnyException();
    }
}
