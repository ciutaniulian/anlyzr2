package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.controlplane.BoardQueuePublisher;
import dev.anlyzr.controlplane.ValidationBoardService;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class McpTeamAccessTest {
    private final ObjectMapper json = new ObjectMapper();
    private final TeamAccessService access = mock(TeamAccessService.class);
    private final ProjectService projects = mock(ProjectService.class);
    private final McpToolRegistry tools = new McpToolRegistry(projects,
            mock(ValidationBoardService.class), mock(BoardQueuePublisher.class),
            mock(McpIdeaCreationService.class), access, json, mock(dev.anlyzr.api.swot.SwotService.class));

    @Test
    void memberLosesMcpProjectAccessImmediatelyAfterRevocation() throws Exception {
        when(access.requireProject("member", "shared"))
                .thenReturn(mock(Project.class))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        when(projects.getProject("member", "shared")).thenReturn(mock(BusinessProjectDto.class));
        var arguments = json.readTree("{\"projectId\":\"shared\"}");

        tools.executeTool("member", null, "anlyzr_inspect_project", arguments);
        assertThatThrownBy(() -> tools.executeTool("member", null, "anlyzr_inspect_project", arguments))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> org.assertj.core.api.Assertions.assertThat(error.getStatusCode())
                                .isEqualTo(HttpStatus.NOT_FOUND));
        verify(projects, times(1)).getProject("member", "shared");
        verify(access, times(2)).requireProject("member", "shared");
    }

    @Test
    void unrelatedProjectIdNeverReachesProjectService() throws Exception {
        when(access.requireProject("member", "foreign"))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        assertThatThrownBy(() -> tools.executeTool("member", null, "anlyzr_get_verdict",
                json.readTree("{\"projectId\":\"foreign\"}")))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(projects);
    }
}
