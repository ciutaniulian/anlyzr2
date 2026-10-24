package dev.anlyzr.security;

import dev.anlyzr.api.auth.McpApiTokenService;
import dev.anlyzr.domain.user.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;
    private final McpApiTokenService mcpApiTokens;

    public JwtAuthFilter(JwtUtil jwtUtil, UserRepository userRepository, McpApiTokenService mcpApiTokens) {
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
        this.mcpApiTokens = mcpApiTokens;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String apiKeyHeader = request.getHeader("X-API-Key");
        String apiKey = (apiKeyHeader != null && !apiKeyHeader.isBlank()) ? apiKeyHeader.trim() : null;

        if (apiKey != null && authenticateMcpToken(apiKey, request)) {
            continueMcpRequest(request, response, filterChain);
            return;
        }

        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7).trim();
            if (token.startsWith("anlyzr_") || token.startsWith("ak_")) {
                authenticateMcpToken(token, request);
                continueMcpRequest(request, response, filterChain);
                return;
            }

            if (jwtUtil.isTokenValid(token)) {
                try {
                    String userId = jwtUtil.extractUserId(token);
                    if (userId != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                        userRepository.findById(userId).ifPresent(user -> {
                            if (!jwtUtil.matchesSessionVersion(token, user.getSessionVersion())) return;
                            var auth = new UsernamePasswordAuthenticationToken(
                                    new AuthenticatedUser(user.getId(), user.getEmail(), user.getRole()),
                                    null,
                                    List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().toUpperCase()))
                            );
                            auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                            SecurityContextHolder.getContext().setAuthentication(auth);
                        });
                    }
                } catch (Exception ignored) {
                    // Invalid token — no authentication set
                }
            }
        }

        filterChain.doFilter(request, response);
    }

    private void continueMcpRequest(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && request.getRequestURI().startsWith("/api/projects")
                && !java.util.Set.of("GET", "HEAD", "OPTIONS").contains(request.getMethod())
                && auth.getAuthorities().stream().noneMatch(a -> "SCOPE_mcp:write".equals(a.getAuthority()))) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN, "MCP write scope required");
            return;
        }
        chain.doFilter(request, response);
    }

    private boolean authenticateMcpToken(String plaintext, HttpServletRequest request) {
        if (!request.getRequestURI().startsWith("/api/mcp/") && !request.getRequestURI().startsWith("/api/projects")) return false;
        return mcpApiTokens.authenticate(plaintext).map(token -> {
            userRepository.findById(token.getUserId()).ifPresent(user -> {
                var authorities = McpApiTokenService.scopes(token).stream()
                        .map(scope -> new SimpleGrantedAuthority("SCOPE_" + scope)).toList();
                var auth = new UsernamePasswordAuthenticationToken(
                        new AuthenticatedUser(user.getId(), user.getEmail(), user.getRole()), token.getId(), authorities);
                auth.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(auth);
            });
            return SecurityContextHolder.getContext().getAuthentication() != null;
        }).orElse(false);
    }
}
