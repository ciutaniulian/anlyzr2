package dev.analyzr.config;

import dev.analyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtPropertiesTest {

    @Test
    void rejectsMissingAndTooShortJwtSecretsInsteadOfPaddingThem() {
        JwtProperties missing = new JwtProperties();
        assertThatThrownBy(missing::validate)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET");

        JwtProperties shortSecret = new JwtProperties();
        shortSecret.setSecret("too-short");
        assertThatThrownBy(shortSecret::validate)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("at least 32 bytes");
    }

    @Test
    void acceptsAValidSecretWithoutTransformingIt() {
        JwtProperties properties = new JwtProperties();
        properties.setSecret("0123456789abcdef0123456789abcdef");
        properties.validate();

        JwtUtil jwtUtil = new JwtUtil(properties);
        assertThatThrownBy(() -> jwtUtil.parseToken("not-a-token"))
                .isInstanceOf(Exception.class);
    }
}
