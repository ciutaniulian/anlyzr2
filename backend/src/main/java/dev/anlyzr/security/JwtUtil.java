package dev.anlyzr.security;

import dev.anlyzr.config.JwtProperties;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;

@Component
public class JwtUtil {

    private static final long REFRESH_TOKEN_TTL_MS = 7L * 24 * 60 * 60 * 1000; // 7 days
    private static final String REFRESH_TYPE = "refresh";

    private final SecretKey key;
    private final long expirationMs;

    public JwtUtil(JwtProperties props) {
        byte[] keyBytes = props.getSecret().getBytes(StandardCharsets.UTF_8);
        this.key = Keys.hmacShaKeyFor(keyBytes);
        this.expirationMs = props.getExpirationMs();
    }

    public String generateToken(String userId, String email) {
        return generateToken(userId, email, 0);
    }

    public String generateToken(String userId, String email, long sessionVersion) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(userId)
                .claim("email", email)
                .claim("sessionVersion", sessionVersion)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    /** Generates a long-lived refresh token (7 days). The {@code type=refresh} claim
     *  distinguishes it from an access token so the two cannot be used interchangeably. */
    public String generateRefreshToken(String userId, String email) {
        return generateRefreshToken(userId, email, 0);
    }

    public String generateRefreshToken(String userId, String email, long sessionVersion) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + REFRESH_TOKEN_TTL_MS);
        return Jwts.builder()
                .subject(userId)
                .claim("email", email)
                .claim("type", REFRESH_TYPE)
                .claim("sessionVersion", sessionVersion)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    public Claims parseToken(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public String extractUserId(String token) {
        return parseToken(token).getSubject();
    }

    public boolean matchesSessionVersion(String token, long currentVersion) {
        Number version = parseToken(token).get("sessionVersion", Number.class);
        return (version == null ? 0 : version.longValue()) == currentVersion;
    }

    public boolean isTokenValid(String token) {
        try {
            Claims claims = parseToken(token);
            return !REFRESH_TYPE.equals(claims.get("type", String.class))
                    && !claims.getExpiration().before(new Date());
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    /** Returns true only if the token is a valid, non-expired refresh token
     *  (i.e. was issued by {@link #generateRefreshToken}). */
    public boolean isRefreshTokenValid(String token) {
        try {
            Claims claims = parseToken(token);
            if (claims.getExpiration().before(new Date())) return false;
            return REFRESH_TYPE.equals(claims.get("type", String.class));
        } catch (JwtException | IllegalArgumentException e) {
            return false;
        }
    }

    public long getExpirationMs() {
        return expirationMs;
    }
}

