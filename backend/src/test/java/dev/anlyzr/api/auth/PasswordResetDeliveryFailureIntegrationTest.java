package dev.anlyzr.api.auth;

import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.IOException;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:reset-delivery;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@ExtendWith(OutputCaptureExtension.class)
class PasswordResetDeliveryFailureIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;
    @MockBean EmailService email;
    @SpyBean OperationalAuditService audit;
    private static final String SECRET_DETAIL = "PRIVATE_PROVIDER_URL_WITH_RESET_TOKEN";

    @Test
    void providerFailurePreservesGenericResponseAndRecordsBoundedFailure(CapturedOutput output) throws Exception {
        User user = user();
        failDelivery(user);
        String registeredResponse = request(user.getEmail());
        String unknownResponse = request(UUID.randomUUID() + "@example.test");
        assertThat(registeredResponse).isEqualTo(unknownResponse).doesNotContain(SECRET_DETAIL, user.getEmail());
        assertThat(output).doesNotContain(SECRET_DETAIL);
        var event = jdbc.queryForMap("SELECT action, resource_type, resource_id, outcome FROM audit_events WHERE user_id = ? AND action = 'AUTH_PASSWORD_RESET_DELIVERY_FAILED'", user.getId());
        assertThat(event).containsEntry("resource_type", "USER").containsEntry("resource_id", user.getId()).containsEntry("outcome", "FAILED");
    }

    @Test
    void failureAuditCannotExposeAccountExistenceOrRawException(CapturedOutput output) throws Exception {
        User user = user();
        failDelivery(user);
        doThrow(new IllegalStateException(SECRET_DETAIL)).when(audit).record(eq(user.getId()), isNull(),
                eq("AUTH_PASSWORD_RESET_DELIVERY_FAILED"), anyString(), anyString(), anyString());
        assertThat(request(user.getEmail())).isEqualTo(request(UUID.randomUUID() + "@example.test"));
        assertThat(output).doesNotContain(SECRET_DETAIL);
    }

    @Test
    void tokenIssuanceFailureAlsoPreservesGenericResponse(CapturedOutput output) throws Exception {
        User user = user();
        doThrow(new IllegalStateException(SECRET_DETAIL)).when(audit).record(eq(user.getId()), isNull(),
                eq("AUTH_PASSWORD_RESET_REQUESTED"), anyString(), anyString(), anyString());
        assertThat(request(user.getEmail())).isEqualTo(request(UUID.randomUUID() + "@example.test"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM password_reset_tokens WHERE user_id = ?", Integer.class, user.getId())).isZero();
        verifyNoInteractions(email);
        assertThat(output).doesNotContain(SECRET_DETAIL);
    }

    private String request(String address) throws Exception {
        return mvc.perform(post("/api/auth/forgot-password").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + address + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }
    private void failDelivery(User user) {
        doThrow(new RuntimeException("SMTP_EMAIL_DISPATCH_FAILED", new IOException(SECRET_DETAIL)))
                .when(email).sendPasswordResetEmail(eq(user.getEmail()), anyString(), anyString());
    }
    private User user() {
        User user = new User(); user.setName("Reset fixture"); user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPassword("unused"); user.setRole("founder"); return users.saveAndFlush(user);
    }
}
