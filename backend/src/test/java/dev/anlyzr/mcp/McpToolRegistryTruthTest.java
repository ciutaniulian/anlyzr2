package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.BranchDto;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.controlplane.BoardQueuePublisher;
import dev.anlyzr.controlplane.ValidationBoardService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class McpToolRegistryTruthTest {
    private final ObjectMapper json = new ObjectMapper();
    private ProjectService projects;
    private McpIdeaCreationService ideaCreation;
    private TeamAccessService teamAccess;
    private McpToolRegistry tools;

    @BeforeEach
    void setUp() {
        projects = mock(ProjectService.class);
        ideaCreation = mock(McpIdeaCreationService.class);
        teamAccess = mock(TeamAccessService.class);
        tools = new McpToolRegistry(projects, mock(ValidationBoardService.class),
                mock(BoardQueuePublisher.class), ideaCreation, teamAccess, json, mock(dev.anlyzr.api.swot.SwotService.class));
    }

    @Test
    void unknownOrForeignProjectNeverResolvesToDemoData() throws Exception {
        when(projects.getProject("user-1", "proj-b2b"))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        when(projects.getProject("user-1", "foreign-project"))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        assertThatThrownBy(() -> tools.executeTool("user-1", null, "anlyzr_inspect_project",
                json.readTree("{\"projectId\":\"proj-b2b\"}")))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> tools.executeTool("user-1", null, "anlyzr_get_verdict",
                json.readTree("{\"projectId\":\"foreign-project\"}")))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void databaseFailureCannotReturnInventedProjectOrBranchIds() throws Exception {
        when(ideaCreation.create(eq("user-1"), any(), any(), any(), any()))
                .thenThrow(new IllegalStateException("Database unavailable"));
        when(projects.getProject("user-1", "foreign-project"))
                .thenThrow(new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        assertThatThrownBy(() -> tools.executeTool("user-1", null, "anlyzr_create_idea",
                json.readTree("{\"name\":\"Test\",\"originalIdea\":\"Idea\",\"targetCustomer\":\"Buyers\"}")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Database unavailable");
        assertThatThrownBy(() -> tools.executeTool("user-1", null, "anlyzr_branch_pivot",
                json.readTree("{\"projectId\":\"foreign-project\",\"name\":\"Pivot\",\"reason\":\"Test\"}")))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void branchWriteFailureCannotReturnInventedSuccess() throws Exception {
        BusinessProjectDto owned = mock(BusinessProjectDto.class);
        when(owned.branches()).thenReturn(java.util.List.of());
        when(projects.getProject("user-1", "owned-project")).thenReturn(owned);
        when(projects.createBranch(eq("user-1"), eq("owned-project"), any()))
                .thenThrow(new IllegalStateException("Database unavailable"));

        assertThatThrownBy(() -> tools.executeTool("user-1", null, "anlyzr_branch_pivot",
                json.readTree("{\"projectId\":\"owned-project\",\"name\":\"Pivot\",\"reason\":\"Test\"}")))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Database unavailable");
    }

    @Test
    void exportedBriefUsesRecordedProjectFieldsAndNoInventedArchitecture() throws Exception {
        BusinessProjectDto owned = mock(BusinessProjectDto.class);
        when(owned.id()).thenReturn("owned-project");
        when(owned.name()).thenReturn("Garden tools");
        when(owned.originalIdea()).thenReturn("Help gardeners track seedlings");
        when(owned.targetCustomer()).thenReturn("Community gardeners");
        when(owned.stage()).thenReturn("research");
        when(owned.recommendedDecision()).thenReturn("BUILD");
        when(projects.getProject("user-1", "owned-project")).thenReturn(owned);

        var result = tools.executeTool("user-1", null, "anlyzr_export_build_spec",
                json.readTree("{\"projectId\":\"owned-project\"}"));
        String brief = ((java.util.Map<?, ?>) ((java.util.List<?>) result.get("content")).get(0)).get("text").toString();
        assertThat(brief).contains("Community gardeners", "Help gardeners track seedlings", "not specified by the recorded project fields")
                .doesNotContain("React 19", "Spring Boot", "MCP Cloud Relay", "invite colleagues", "Strongest Validated Signal");

        var jsonResult = tools.executeTool("user-1", null, "anlyzr_export_build_spec",
                json.readTree("{\"projectId\":\"owned-project\",\"format\":\"json\"}"));
        String jsonBody = ((java.util.Map<?, ?>) ((java.util.List<?>) jsonResult.get("content")).get(0)).get("text").toString();
        assertThat(json.readTree(jsonBody).path("briefMarkdown").asText()).contains("Community gardeners");
    }

    @Test
    void branchResponseUsesPersistedFieldsWithoutFallbackLabels() throws Exception {
        BusinessProjectDto before = mock(BusinessProjectDto.class);
        BusinessProjectDto after = mock(BusinessProjectDto.class);
        BranchDto persisted = new BranchDto("branch-1", "owned-project", null, null, null, "Actual branch", "Reason",
                java.util.List.of(), null, "Actual value", "", "", null, "queued", 40, "now");
        when(before.branches()).thenReturn(java.util.List.of());
        when(after.branches()).thenReturn(java.util.List.of(persisted));
        when(projects.getProject("user-1", "owned-project")).thenReturn(before);
        when(projects.createBranch(eq("user-1"), eq("owned-project"), any())).thenReturn(after);

        var result = tools.executeTool("user-1", null, "anlyzr_branch_pivot",
                json.readTree("{\"projectId\":\"owned-project\",\"name\":\"Requested name\",\"reason\":\"Test\"}"));
        String body = ((java.util.Map<?, ?>) ((java.util.List<?>) result.get("content")).get(0)).get("text").toString();
        var response = json.readTree(body);
        assertThat(response.path("branchName").asText()).isEqualTo("Actual branch");
        assertThat(response.path("newTargetCustomer").isNull()).isTrue();
        assertThat(response.path("newValueProposition").asText()).isEqualTo("Actual value");
        assertThat(response.path("status").asText()).isEqualTo("queued");
    }
}
