package dev.anlyzr.config;

import dev.anlyzr.api.customdomain.HostDomainRoutingFilter;
import dev.anlyzr.security.JwtAuthFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.context.RequestAttributeSecurityContextRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final HostDomainRoutingFilter hostDomainRoutingFilter;
    private final CorsProperties corsProperties;
    private final Environment environment;

    public SecurityConfig(
            JwtAuthFilter jwtAuthFilter,
            HostDomainRoutingFilter hostDomainRoutingFilter,
            CorsProperties corsProperties,
            Environment environment
    ) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.hostDomainRoutingFilter = hostDomainRoutingFilter;
        this.corsProperties = corsProperties;
        this.environment = environment;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .securityContext(context -> context.requireExplicitSave(false)
                .securityContextRepository(new RequestAttributeSecurityContextRepository()))
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(new org.springframework.security.web.authentication.HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
            )
            .headers(headers -> headers
                .frameOptions(HeadersConfigurer.FrameOptionsConfig::sameOrigin) // H2 console
            )
            .authorizeHttpRequests(auth -> {
                auth.requestMatchers(
                        "/api/auth/login",
                        "/api/capabilities",
                        "/api/auth/register",
                        "/api/auth/oauth",
                        "/api/auth/refresh",
                        "/api/auth/forgot-password",
                        "/api/auth/reset-password"
                    ).permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/auth/mcp-device/start", "/api/auth/mcp-device/token").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/subscription/webhook").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/webhooks/**").permitAll()
                    .requestMatchers(HttpMethod.GET, "/api/public/**").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/public/**").permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/client-errors").permitAll()
                    .requestMatchers("/actuator/health").permitAll();
                if (environment.matchesProfiles("dev")) {
                    auth.requestMatchers("/h2-console/**").permitAll();
                }
                auth.anyRequest().authenticated();
            })
            .addFilterAfter(hostDomainRoutingFilter, org.springframework.web.filter.CorsFilter.class)
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        java.util.List<String> origins = new java.util.ArrayList<>();
        if (corsProperties.getAllowedOrigins() != null) {
            origins.addAll(corsProperties.getAllowedOrigins());
        }
        // Wildcard patterns for Vercel preview deployments, Cloudflare tunnels, and local dev.
        // In production these wildcards are intentionally excluded — only explicit origins from
        // CORS_ALLOWED_ORIGINS are trusted. This prevents any Vercel deployment from making
        // credentialed API requests to a production backend.
        if (environment.matchesProfiles("dev") || environment.matchesProfiles("test")) {
            origins.add("https://*.vercel.app");
            origins.add("https://*.trycloudflare.com");
            origins.add("http://*.trycloudflare.com");
            origins.add("http://localhost:*");
            origins.add("http://127.0.0.1:*");
        }

        config.setAllowedOriginPatterns(origins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
