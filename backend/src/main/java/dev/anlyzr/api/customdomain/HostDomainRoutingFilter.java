package dev.anlyzr.api.customdomain;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.customdomain.CustomDomain;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@Component
public class HostDomainRoutingFilter extends OncePerRequestFilter {

    private final CustomDomainService customDomainService;
    private final ObjectMapper objectMapper;

    public HostDomainRoutingFilter(CustomDomainService customDomainService) {
        this(customDomainService, new ObjectMapper());
    }

    @Autowired
    public HostDomainRoutingFilter(CustomDomainService customDomainService, ObjectMapper objectMapper) {
        this.customDomainService = customDomainService;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        // 1. Allow preflight OPTIONS
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String hostHeader = null;
        Enumeration<String> hostHeaders = request.getHeaders("Host");
        if (hostHeaders != null) {
            Set<String> distinctHosts = new LinkedHashSet<>();
            while (hostHeaders.hasMoreElements()) {
                String candidate = hostHeaders.nextElement();
                if (candidate != null && !candidate.isBlank()) {
                    distinctHosts.add(candidate.trim().toLowerCase(Locale.ROOT));
                    if (hostHeader == null) {
                        hostHeader = candidate;
                    }
                }
            }
            if (distinctHosts.size() > 1) {
                writeUnlinkedResponse(response, String.join(", ", distinctHosts));
                return;
            }
        }
        if (hostHeader == null) {
            hostHeader = request.getHeader("Host");
        }
        String domain = normalizeHost(hostHeader);

        // 2. Bypass for system hosts or empty host
        if (request.getRequestURI().equals("/actuator/health") || domain.isBlank() || customDomainService.isSystemHost(domain)) {
            filterChain.doFilter(request, response);
            return;
        }

        // 3. Custom Domain Lookup - must be verified
        Optional<CustomDomain> domainOpt = customDomainService.findRoutableDomain(domain);
        if (domainOpt.isEmpty()) {
            writeUnlinkedResponse(response, domain);
            return;
        }

        CustomDomain customDomain = domainOpt.get();
        request.setAttribute("anlyzr_custom_domain", customDomain);
        request.setAttribute("anlyzr_project_id", customDomain.getProjectId());
        request.setAttribute("anlyzr_landing_page_id", customDomain.getLandingPageId());

        // 4. Security Guard: Prevent access to internal endpoints (like /api/projects or /api/auth) from custom domain
        String uri = request.getRequestURI();
        if (!uri.startsWith("/api/public/") && !uri.equals("/") && !uri.startsWith("/assets/") && !uri.equals("/favicon.ico")) {
            response.setStatus(HttpServletResponse.SC_NOT_FOUND);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.getWriter().write(objectMapper.writeValueAsString(Map.of("error", "Endpoint not accessible on custom domain")));
            return;
        }

        // 5. Root request forwarding
        if (uri.equals("/")) {
            request.getRequestDispatcher("/api/public/custom-domain/resolve").forward(request, response);
            return;
        }

        filterChain.doFilter(request, response);
    }

    private void writeUnlinkedResponse(HttpServletResponse response, String domain) throws IOException {
        response.setStatus(HttpServletResponse.SC_NOT_FOUND);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("error", "Domain is not connected to an active Anlyzr landing page");
        payload.put("domain", domain);
        payload.put("status", "unlinked");
        response.getWriter().write(objectMapper.writeValueAsString(payload));
    }

    private String normalizeHost(String rawHost) {
        if (rawHost == null) return "";
        String host = rawHost.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith("[")) {
            int closeBracket = host.indexOf(']');
            if (closeBracket > 1 && (closeBracket == host.length() - 1 || host.charAt(closeBracket + 1) == ':')) {
                return host.substring(1, closeBracket);
            }
            return host;
        }
        int colonIdx = host.indexOf(':');
        if (colonIdx != -1 && colonIdx == host.lastIndexOf(':')) {
            return host.substring(0, colonIdx);
        }
        return host;
    }

}

