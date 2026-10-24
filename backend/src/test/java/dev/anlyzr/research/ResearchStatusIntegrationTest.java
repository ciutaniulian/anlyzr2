package dev.anlyzr.research;

import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class ResearchStatusIntegrationTest {
    @Autowired MockMvc mvc;
    @MockBean TavilySearchClient client;

    @Test
    void onlyAuthenticatedClientsSeeConfigurationWithoutCallingTheProvider() throws Exception {
        mvc.perform(get("/api/research/status")).andExpect(status().isUnauthorized());
        var auth = authentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser("test-user", "founder@example.test", "founder"), null, List.of()));
        for (boolean configured : List.of(false, true)) {
            when(client.isConfigured()).thenReturn(configured);
            mvc.perform(get("/api/research/status").with(auth)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.state").value(configured ? "configured" : "unavailable"))
                    .andExpect(jsonPath("$.externalAvailable").value(configured))
                    .andExpect(jsonPath("$.syntheticAvailable").value(true))
                    .andExpect(jsonPath("$.apiKey").doesNotExist());
        }
        verify(client, times(2)).isConfigured();
        verifyNoMoreInteractions(client);
    }
}
