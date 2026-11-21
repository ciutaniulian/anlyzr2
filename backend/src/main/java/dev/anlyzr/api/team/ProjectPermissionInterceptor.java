package dev.anlyzr.api.team;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import java.util.Map;
import java.util.Set;

/** A default write gate also protects project endpoints added after the service-level checks. */
@Configuration
public class ProjectPermissionInterceptor implements WebMvcConfigurer, HandlerInterceptor {
    private final TeamAccessService access;
    public ProjectPermissionInterceptor(TeamAccessService access) { this.access = access; }
    @Override public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/projects/**");
    }
    @Override public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedUser actor)) return true;
        String projectId = extractProjectId(request);
        if (projectId == null || projectId.isBlank()) return true;
        String path = resolvePath(request);
        TeamPermission permission = permission(request.getMethod(), path);
        access.requireProject(actor.userId(), projectId, permission);
        return true;
    }

    private static String extractProjectId(HttpServletRequest request) {
        Object attr = request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        if (!(attr instanceof Map<?, ?> vars)) return null;
        for (String key : new String[] {"projectId", "id", "project"}) {
            Object val = vars.get(key);
            if (val instanceof String s && !s.isBlank()) {
                return s;
            }
        }
        return null;
    }

    private static String resolvePath(HttpServletRequest request) {
        Object attr = request.getAttribute(HandlerMapping.PATH_WITHIN_HANDLER_MAPPING_ATTRIBUTE);
        if (attr instanceof String within && !within.isBlank()) {
            return within;
        }
        String contextPath = request.getContextPath() != null ? request.getContextPath() : "";
        String uri = request.getRequestURI();
        return uri.startsWith(contextPath) ? uri.substring(contextPath.length()) : uri;
    }

    static TeamPermission permission(String method, String path) {
        if (Set.of("GET", "HEAD", "OPTIONS").contains(method)) return TeamPermission.PROJECT_READ;
        if (path.contains("/validation-board") || path.contains("/autonomous/"))
            return TeamPermission.BOARD_RUN;
        if (path.endsWith("/research") || path.endsWith("/reply-synthesis")) return TeamPermission.RESEARCH_RUN;
        if (path.endsWith("/dispatch") || path.endsWith("/approve") || path.endsWith("/reconcile")
                || (path.contains("/deliveries/") && path.endsWith("/retry"))
                || path.contains("/outreach-messages/")) return TeamPermission.OUTREACH_SEND;
        return TeamPermission.PROJECT_WRITE;
    }
}
