package dev.anlyzr.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import jakarta.annotation.PostConstruct;
import java.net.URI;
import java.util.List;

@Component
@ConfigurationProperties(prefix = "anlyzr.cors")
public class CorsProperties {
    private final Environment environment;
    private List<String> allowedOrigins = List.of(
            "http://localhost:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5173"
    );

    public CorsProperties(Environment environment) { this.environment = environment; }

    @PostConstruct
    void validate() {
        boolean production = environment.matchesProfiles("prod") || environment.matchesProfiles("production");
        boolean privateTest = environment.matchesProfiles("aws-test");
        if (!production && !privateTest) return;
        if (allowedOrigins == null || allowedOrigins.isEmpty()) {
            throw new IllegalStateException("Production requires explicit CORS_ALLOWED_ORIGINS");
        }
        for (String origin : allowedOrigins) {
            if (origin == null || origin.isBlank() || origin.contains("*")) {
                throw new IllegalStateException("Production CORS origins must be exact HTTPS origins");
            }
            try {
                URI uri = URI.create(origin.trim());
                int port = uri.getPort();
                boolean validPort = port == -1 || port > 0 && port <= 65535;
                boolean exactAuthority = uri.getHost() != null && uri.getRawAuthority().equalsIgnoreCase(
                        uri.getHost() + (port == -1 ? "" : ":" + port));
                boolean loopbackTunnel = privateTest && !production && "http".equalsIgnoreCase(uri.getScheme()) &&
                        ("localhost".equalsIgnoreCase(uri.getHost()) || "127.0.0.1".equals(uri.getHost())) && port > 0;
                if (!("https".equalsIgnoreCase(uri.getScheme()) || loopbackTunnel) || !validPort || !exactAuthority ||
                        uri.getUserInfo() != null || uri.getRawQuery() != null || uri.getRawFragment() != null ||
                        (uri.getRawPath() != null && !uri.getRawPath().isEmpty())) {
                    throw new IllegalStateException("Production CORS origins must be exact HTTPS origins");
                }
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException("Production CORS origins must be exact HTTPS origins", e);
            }
        }
    }

    public List<String> getAllowedOrigins() { return allowedOrigins; }
    public void setAllowedOrigins(List<String> allowedOrigins) { this.allowedOrigins = allowedOrigins; }
}
