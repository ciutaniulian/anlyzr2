package dev.anlyzr.controlplane;

import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ValidationBoardServiceLimitsTest {

    @Mock private ProjectRepository projects;
    @Mock private ValidationRunRepository runs;
    @Mock private AgentTaskRepository tasks;
    @Mock private TaskDependencyRepository dependencies;
    @Mock private BoardRunAvailability availability;

    @InjectMocks
    private ValidationBoardService service;

    private Project sampleProject;

    @BeforeEach
    void setUp() {
        sampleProject = new Project();
        sampleProject.setId("proj-1");
        sampleProject.setUserId("user-1");
        sampleProject.setName("Test Project");
        sampleProject.setOriginalIdea("A valid short business idea");
        sampleProject.setTargetCustomer("Small businesses");

        when(projects.existsByIdAndUserId("proj-1", "user-1")).thenReturn(true);
        when(projects.findById("proj-1")).thenReturn(Optional.of(sampleProject));
        when(runs.findByUserIdAndIdempotencyKey(any(), any())).thenReturn(Optional.empty());
    }

    @Test
    void rejectsWhenConcurrencyLimitReached() {
        ReflectionTestUtils.setField(service, "maxGlobalRuns", 0);
        ReflectionTestUtils.setField(service, "maxRunsPerUser", 0);
        ReflectionTestUtils.setField(service, "maxConcurrentRuns", 2);
        when(runs.countByStatusIn(List.of("queued", "running"))).thenReturn(2L);

        assertThatThrownBy(() -> service.start("user-1", "proj-1", "key-1", "bedrock", "claude"))
                .isInstanceOfSatisfying(ResponseStatusException.class, ex -> {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(ex.getReason()).contains("System concurrency limit reached");
                });
    }

    @Test
    void rejectsWhenUserQuotaReached() {
        ReflectionTestUtils.setField(service, "maxGlobalRuns", 0);
        ReflectionTestUtils.setField(service, "maxRunsPerUser", 5);
        ReflectionTestUtils.setField(service, "maxConcurrentRuns", 0);
        when(runs.countByUserId("user-1")).thenReturn(5L);

        assertThatThrownBy(() -> service.start("user-1", "proj-1", "key-2", "bedrock", "claude"))
                .isInstanceOfSatisfying(ResponseStatusException.class, ex -> {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(ex.getReason()).contains("User run quota reached");
                });
    }

    @Test
    void rejectsWhenGlobalTestRunBudgetReached() {
        ReflectionTestUtils.setField(service, "maxGlobalRuns", 50);
        when(runs.count()).thenReturn(50L);

        assertThatThrownBy(() -> service.start("user-1", "proj-1", "key-3", "bedrock", "claude"))
                .isInstanceOfSatisfying(ResponseStatusException.class, ex -> {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
                    assertThat(ex.getReason()).contains("Global test run budget reached");
                });
    }

    @Test
    void rejectsOversizedIdeaInput() {
        ReflectionTestUtils.setField(service, "maxGlobalRuns", 0);
        ReflectionTestUtils.setField(service, "maxRunsPerUser", 0);
        ReflectionTestUtils.setField(service, "maxConcurrentRuns", 0);

        sampleProject.setOriginalIdea("A".repeat(5001));

        assertThatThrownBy(() -> service.start("user-1", "proj-1", "key-4", "bedrock", "claude"))
                .isInstanceOfSatisfying(ResponseStatusException.class, ex -> {
                    assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(ex.getReason()).contains("Project idea exceeds maximum allowed length");
                });
    }
}
