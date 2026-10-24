package dev.anlyzr.api.team;

import dev.anlyzr.security.AuthenticatedUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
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
        String path = request.getRequestURI().substring(request.getContextPath().length());
        String[] parts = path.split("/");
        if (parts.length < 4) return true;
        TeamPermission permission = permission(request.getMethod(), path);
        access.requireProject(actor.userId(), parts[3], permission);
        return true;
    }
    static TeamPermission permission(String method, String path) {
        if (Set.of("GET", "HEAD", "OPTIONS").contains(method)) return TeamPermission.PROJECT_READ;
        if (path.contains("/validation-runs") || path.contains("/validation-board") || path.contains("/autonomous/"))
            return TeamPermission.BOARD_RUN;
        if (path.endsWith("/research") || path.endsWith("/reply-synthesis")) return TeamPermission.RESEARCH_RUN;
        if (path.endsWith("/dispatch") || path.endsWith("/approve") || path.endsWith("/reconcile")
                || path.contains("/deliveries/") && path.endsWith("/retry")) return TeamPermission.OUTREACH_SEND;
        return TeamPermission.PROJECT_WRITE;
    }
}
