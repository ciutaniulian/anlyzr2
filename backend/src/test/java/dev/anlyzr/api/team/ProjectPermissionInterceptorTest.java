package dev.anlyzr.api.team;

import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.servlet.HandlerMapping;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class ProjectPermissionInterceptorTest {

    @Test
    void extractsProjectIdFromTemplateVariablesAcrossControllersAndContextPaths() {
        TeamAccessService access = mock(TeamAccessService.class);
        ProjectPermissionInterceptor interceptor = new ProjectPermissionInterceptor(access);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        new AuthenticatedUser("user-1", "u@example.test", "founder"), null, List.of()));
        try {
            // 1. {id} template var with non-empty contextPath
            MockHttpServletRequest reqId = new MockHttpServletRequest("PATCH", "/app/api/projects/proj-id/outreach-messages/msg-1");
            reqId.setContextPath("/app");
            reqId.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE, Map.of("id", "proj-id", "msgId", "msg-1"));
            reqId.setAttribute(HandlerMapping.PATH_WITHIN_HANDLER_MAPPING_ATTRIBUTE, "/api/projects/proj-id/outreach-messages/msg-1");
            assertThat(interceptor.preHandle(reqId, new MockHttpServletResponse(), new Object())).isTrue();
            verify(access).requireProject("user-1", "proj-id", TeamPermission.OUTREACH_SEND);

            // 2. {projectId} template var
            MockHttpServletRequest reqProjectId = new MockHttpServletRequest("POST", "/api/projects/proj-2/domains");
            reqProjectId.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE, Map.of("projectId", "proj-2"));
            reqProjectId.setAttribute(HandlerMapping.PATH_WITHIN_HANDLER_MAPPING_ATTRIBUTE, "/api/projects/proj-2/domains");
            assertThat(interceptor.preHandle(reqProjectId, new MockHttpServletResponse(), new Object())).isTrue();
            verify(access).requireProject("user-1", "proj-2", TeamPermission.PROJECT_WRITE);

            // 3. {project} template var
            MockHttpServletRequest reqProject = new MockHttpServletRequest("PUT", "/api/projects/proj-3/campaigns/camp-1/tracking");
            reqProject.setAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE, Map.of("project", "proj-3", "campaign", "camp-1"));
            reqProject.setAttribute(HandlerMapping.PATH_WITHIN_HANDLER_MAPPING_ATTRIBUTE, "/api/projects/proj-3/campaigns/camp-1/tracking");
            assertThat(interceptor.preHandle(reqProject, new MockHttpServletResponse(), new Object())).isTrue();
            verify(access).requireProject("user-1", "proj-3", TeamPermission.PROJECT_WRITE);

            // 4. Unmatched route (no URI_TEMPLATE_VARIABLES_ATTRIBUTE) skips cleanly
            TeamAccessService unusedAccess = mock(TeamAccessService.class);
            ProjectPermissionInterceptor unmatchedInterceptor = new ProjectPermissionInterceptor(unusedAccess);
            MockHttpServletRequest unmatched = new MockHttpServletRequest("GET", "/api/projects/unknown/not-mapped");
            assertThat(unmatchedInterceptor.preHandle(unmatched, new MockHttpServletResponse(), new Object())).isTrue();
            verifyNoInteractions(unusedAccess);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }
}
