package dev.anlyzr.api.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.config.EmailProperties;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Properties;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Flow;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(OutputCaptureExtension.class)
class SmtpEmailServicePrivacyTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test
    void consoleSimulationNeverLogsRecoveryOrInvitationSecrets(CapturedOutput output) {
        var service = new SmtpEmailService(properties("console"), new MockEnvironment());
        service.sendPasswordResetEmail("user@example.test", "PRIVATE_RESET_TOKEN",
                "https://app.example.test/reset?token=PRIVATE_RESET_TOKEN");
        service.sendTeamInvitationEmail("user@example.test", "Owner",
                "https://app.example.test/invite#token=PRIVATE_INVITATION_TOKEN");
        assertThat(output).doesNotContain("PRIVATE_RESET_TOKEN", "PRIVATE_INVITATION_TOKEN");
    }

    @Test
    void hostedTestCannotFallBackToConsoleAndDisabledEmailFailsBeforeLogging(CapturedOutput output) {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("aws-test");
        var service = new SmtpEmailService(properties("console"), environment);
        assertThatThrownBy(() -> service.sendPasswordResetEmail("user@example.test", "PRIVATE_TOKEN",
                "https://app.example.test/reset?token=PRIVATE_TOKEN")).isInstanceOf(IllegalStateException.class);
        environment.setProperty("anlyzr.auth.email-flows-enabled", "false");
        assertThatThrownBy(() -> service.sendTeamInvitationEmail("user@example.test", "Owner",
                "https://app.example.test/invite#token=PRIVATE_TOKEN")).isInstanceOf(IllegalStateException.class);
        assertThat(output).doesNotContain("PRIVATE_TOKEN");
    }

    @Test
    void sendgridOutreachDisablesProviderTrackingInEveryPayload() throws Exception {
        EmailProperties properties = properties("sendgrid");
        SmtpEmailService service = new SmtpEmailService(properties, production());
        HttpClient http = successfulHttp(service);
        service.sendOutreachEmail("buyer@example.test", "Owner", "Subject", "<p>Body</p>", "key", null);
        var request = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any(HttpResponse.BodyHandler.class));
        assertTrackingDisabled(json.readTree(body(request.getValue())));
    }

    @Test
    void resetPayloadEscapesDisplayNameAndLinkAndDisablesTracking() throws Exception {
        EmailProperties properties = properties("sendgrid");
        ReflectionTestUtils.setField(properties, "fromName", "Anlyzr \"Team\"");
        SmtpEmailService service = new SmtpEmailService(properties, production());
        HttpClient http = successfulHttp(service);
        service.sendPasswordResetEmail("user@example.test", "LOCAL_RESET_TOKEN",
                "https://app.example.test/reset?token=LOCAL_RESET_TOKEN&mode=team");
        var request = org.mockito.ArgumentCaptor.forClass(HttpRequest.class);
        verify(http).send(request.capture(), any(HttpResponse.BodyHandler.class));
        JsonNode payload = json.readTree(body(request.getValue()));
        assertThat(payload.path("from").path("name").asText()).isEqualTo("Anlyzr \"Team\"");
        assertThat(payload.path("content").path(0).path("value").asText())
                .contains("token=LOCAL_RESET_TOKEN&amp;mode=team");
        assertTrackingDisabled(payload);
    }

    @ParameterizedTest
    @ValueSource(strings = {"reset", "outreach"})
    void sendgridSmtpOverridesTrackingWithoutChangingGenericSmtp(String kind) throws Exception {
        for (String host : new String[]{"smtp.sendgrid.net", "smtp.example.test"}) {
            EmailProperties properties = properties("smtp");
            ReflectionTestUtils.setField(properties, "host", host);
            MimeMessage mime = new MimeMessage(Session.getInstance(new Properties()));
            try (var senders = mockConstruction(JavaMailSenderImpl.class,
                    (sender, context) -> {
                        when(sender.createMimeMessage()).thenReturn(mime);
                        when(sender.getJavaMailProperties()).thenReturn(new Properties());
                    })) {
                SmtpEmailService service = new SmtpEmailService(properties, production());
                if (kind.equals("reset")) service.sendPasswordResetEmail("user@example.test", "LOCAL_RESET_TOKEN", "https://app.example.test/reset");
                else service.sendOutreachEmail("buyer@example.test", "Owner", "Subject", "<p>Body</p>", "key", null);
                verify(senders.constructed().getFirst()).send(mime);
                String header = mime.getHeader("X-SMTPAPI", null);
                if (host.equals("smtp.sendgrid.net")) {
                    assertThat(header).isNotNull();
                    JsonNode filters = json.readTree(header).path("filters");
                    assertThat(filters.path("clicktrack").path("settings").path("enable").asInt(-1)).isZero();
                    assertThat(filters.path("clicktrack").path("settings").path("enable_text")).isEqualTo(json.readTree("false"));
                    assertThat(filters.path("opentrack").path("settings").path("enable").asInt(-1)).isZero();
                    assertThat(filters.path("ganalytics").path("settings").path("enable").asInt(-1)).isZero();
                } else assertThat(header).isNull();
            }
        }
    }

    @Test
    void unknownProductionProviderCannotLogOrPretendToDeliverResetSecret(CapturedOutput output) {
        var service = new SmtpEmailService(properties("misspelled-provider"), production());
        assertThatThrownBy(() -> service.sendPasswordResetEmail("user@example.test", "LOCAL_RESET_TOKEN",
                "https://app.example.test/reset?token=LOCAL_RESET_TOKEN"))
                .isInstanceOf(IllegalStateException.class);
        assertThat(output).doesNotContain("LOCAL_RESET_TOKEN");
    }

    @ParameterizedTest
    @ValueSource(strings = {"smtp", "sendgrid"})
    void incompleteConfiguredOutreachProviderCannotPretendToSendInDevelopment(String provider) {
        EmailProperties properties = properties(provider);
        ReflectionTestUtils.setField(properties, provider.equals("smtp") ? "host" : "sendgridApiKey", "");
        var service = new SmtpEmailService(properties, new MockEnvironment());
        assertThat(service.getOutreachProviderStatus()).isEqualTo(EmailService.OutreachProviderStatus.BLOCKED_EXTERNAL);
        assertThatThrownBy(() -> service.sendOutreachEmail("buyer@example.test", "Owner", "Subject", "<p>Body</p>", "key", null))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void transportFailureDoesNotExposeRawProviderDetailsInMessagesOrLogs(CapturedOutput output) throws Exception {
        SmtpEmailService service = new SmtpEmailService(properties("sendgrid"), production());
        HttpClient http = mock(HttpClient.class);
        ReflectionTestUtils.setField(service, "httpClient", http);
        IOException cause = new IOException("LOCAL_SECRET_PROVIDER_DETAIL");
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenThrow(cause);
        assertThatThrownBy(() -> service.sendOutreachEmail("buyer@example.test", "Owner", "Subject", "<p>Body</p>", "key", null))
                .isInstanceOf(RuntimeException.class).hasCause(cause)
                .hasMessageNotContaining("LOCAL_SECRET_PROVIDER_DETAIL");
        assertThat(output).doesNotContain("LOCAL_SECRET_PROVIDER_DETAIL");
    }

    private void assertTrackingDisabled(JsonNode payload) throws Exception {
        JsonNode settings = payload.path("tracking_settings");
        assertThat(settings.path("click_tracking").path("enable")).isEqualTo(json.readTree("false"));
        assertThat(settings.path("click_tracking").path("enable_text")).isEqualTo(json.readTree("false"));
        assertThat(settings.path("open_tracking").path("enable")).isEqualTo(json.readTree("false"));
        assertThat(settings.path("ganalytics").path("enable")).isEqualTo(json.readTree("false"));
    }
    private HttpClient successfulHttp(SmtpEmailService service) throws Exception {
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(202);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);
        ReflectionTestUtils.setField(service, "httpClient", http);
        return http;
    }
    private String body(HttpRequest request) throws Exception {
        var bytes = new ByteArrayOutputStream();
        var complete = new CompletableFuture<Void>();
        request.bodyPublisher().orElseThrow().subscribe(new Flow.Subscriber<ByteBuffer>() {
            public void onSubscribe(Flow.Subscription subscription) { subscription.request(Long.MAX_VALUE); }
            public void onNext(ByteBuffer buffer) { byte[] chunk = new byte[buffer.remaining()]; buffer.get(chunk); bytes.writeBytes(chunk); }
            public void onError(Throwable error) { complete.completeExceptionally(error); }
            public void onComplete() { complete.complete(null); }
        });
        complete.get(1, TimeUnit.SECONDS);
        return bytes.toString(StandardCharsets.UTF_8);
    }
    private EmailProperties properties(String provider) {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", provider);
        ReflectionTestUtils.setField(properties, "host", "smtp.example.test");
        ReflectionTestUtils.setField(properties, "username", "sender");
        ReflectionTestUtils.setField(properties, "password", "local-test-password");
        ReflectionTestUtils.setField(properties, "sendgridApiKey", "local-test-api-key");
        ReflectionTestUtils.setField(properties, "fromAddress", "sender@example.test");
        ReflectionTestUtils.setField(properties, "fromName", "Anlyzr");
        return properties;
    }
    private MockEnvironment production() {
        MockEnvironment environment = new MockEnvironment(); environment.setActiveProfiles("prod"); return environment;
    }
}
