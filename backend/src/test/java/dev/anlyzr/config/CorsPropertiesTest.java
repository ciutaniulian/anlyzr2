package dev.anlyzr.config;

import org.junit.jupiter.api.Test;
import org.springframework.core.env.Environment;
import org.springframework.mock.env.MockEnvironment;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CorsPropertiesTest {
    private final Environment environment = mock(Environment.class);

    @Test
    void productionRejectsInheritedAndWildcardOrigins() {
        when(environment.matchesProfiles("prod")).thenReturn(true);
        CorsProperties properties = new CorsProperties(environment);
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
        properties.setAllowedOrigins(List.of("https://*.trycloudflare.com"));
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
        properties.setAllowedOrigins(List.of("http://greenitbm.vercel.app"));
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
        properties.setAllowedOrigins(List.of());
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void productionAcceptsOnlyExactHttpsOrigins() {
        when(environment.matchesProfiles("prod")).thenReturn(true);
        CorsProperties properties = new CorsProperties(environment);
        properties.setAllowedOrigins(List.of("https://app.example.com", "https://preview.example.com:8443"));
        assertThatCode(properties::validate).doesNotThrowAnyException();
        properties.setAllowedOrigins(List.of("https://app.example.com/path"));
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void developmentRetainsLocalOrigins() {
        CorsProperties properties = new CorsProperties(environment);
        assertThatCode(properties::validate).doesNotThrowAnyException();
    }

    @Test
    void privateProfileAcceptsExactHttpsOrExplicitLoopbackTunnelPorts() {
        MockEnvironment privateEnvironment = new MockEnvironment();
        privateEnvironment.setActiveProfiles("aws-test");
        CorsProperties properties = new CorsProperties(privateEnvironment);
        properties.setAllowedOrigins(List.of("http://localhost:8088", "http://127.0.0.1:8088", "https://test.example.com"));
        assertThatCode(properties::validate).doesNotThrowAnyException();
        privateEnvironment.setActiveProfiles("aws-test", "prod");
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://localhost", "http://localhost:*", "http://localhost:0", "http://127.0.0.1:65536",
            "http://192.168.1.1:8088", "https://*.example.com", "https://user:pass@example.com",
            "https://test.example.com/path", "https://test.example.com?x=1", "https://test.example.com#fragment",
            "https://test.example.com:", "https://test.example.com:65536"})
    void privateProfileRejectsNonOriginOrNonPrivateHttpValues(String origin) {
        MockEnvironment privateEnvironment = new MockEnvironment();
        privateEnvironment.setActiveProfiles("aws-test");
        CorsProperties properties = new CorsProperties(privateEnvironment);
        properties.setAllowedOrigins(List.of(origin));
        assertThatThrownBy(properties::validate).isInstanceOf(IllegalStateException.class);
    }
}
