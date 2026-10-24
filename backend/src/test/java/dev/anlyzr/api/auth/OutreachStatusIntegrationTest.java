package dev.anlyzr.api.auth;

import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"OUTREACH_TRACKING_ENABLED=true", "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:outreach-status;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OutreachStatusIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JwtUtil jwt;

    @Test
    void requiresAuthenticationAndNeverAdvertisesUnsupportedTracking() throws Exception {
        mvc.perform(get("/api/auth/outreach-status")).andExpect(status().isUnauthorized());
        User user = new User(); user.setName("Status user"); user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("unused"); user.setRole("founder"); users.saveAndFlush(user);
        mvc.perform(get("/api/auth/outreach-status").header("Authorization", "Bearer " + jwt.generateToken(user.getId(), user.getEmail())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.trackingEnabled").value(false))
                .andExpect(jsonPath("$.trackingSupported").value(false));
    }
}
