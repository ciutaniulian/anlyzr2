package dev.anlyzr.security;

import dev.anlyzr.config.JwtProperties;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import static org.assertj.core.api.Assertions.assertThat;

class JwtTokenBoundaryTest {
    @Test
    void acceptsLegacySignedAccessTokensAndChecksSignatureExpiryAndRefreshType() {
        String testSecret = "local-test-jwt-signing-secret-more-than-32-bytes";
        JwtProperties properties = new JwtProperties();
        properties.setSecret(testSecret);
        JwtUtil jwt = new JwtUtil(properties);
        var key = Keys.hmacShaKeyFor(testSecret.getBytes(StandardCharsets.UTF_8));
        String legacyAccess = Jwts.builder().subject("user").expiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(key).compact();
        String expiredAccess = Jwts.builder().subject("user").expiration(new Date(1)).signWith(key).compact();
        String expiredRefresh = Jwts.builder().subject("user").claim("type", "refresh").expiration(new Date(1)).signWith(key).compact();
        assertThat(jwt.isTokenValid(legacyAccess)).isTrue();
        assertThat(jwt.isRefreshTokenValid(legacyAccess)).isFalse();
        assertThat(jwt.isTokenValid(jwt.generateRefreshToken("user", "user@example.test"))).isFalse();
        assertThat(jwt.isTokenValid(expiredAccess)).isFalse();
        assertThat(jwt.isRefreshTokenValid(expiredRefresh)).isFalse();
        assertThat(jwt.isTokenValid("invalid.signature.token")).isFalse();
    }
}
