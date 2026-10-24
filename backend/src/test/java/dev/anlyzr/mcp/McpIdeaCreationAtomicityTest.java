package dev.anlyzr.mcp;

import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

@SpringBootTest
@ActiveProfiles("dev")
class McpIdeaCreationAtomicityTest {
    @Autowired McpIdeaCreationService ideaCreation;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @SpyBean ProjectService projectService;

    @Test
    void aHypothesisFailureRollsBackTheNewProject() {
        User user = new User();
        user.setEmail("atomic." + System.nanoTime() + "@example.test");
        user.setName("Atomic test");
        user.setRole("founder");
        user.setPassword("test-password-hash");
        user = users.saveAndFlush(user);
        String userId = user.getId();

        doThrow(new IllegalStateException("Hypothesis write failed"))
                .when(projectService).createHypothesis(anyString(), anyString(), any());

        assertThatThrownBy(() -> ideaCreation.create(userId, "Atomic idea", "Plan gardens", "Gardeners", "b2b_saas"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Hypothesis write failed");
        assertThat(projects.findByUserIdOrderByCreatedAtDesc(userId)).isEmpty();
    }
}
