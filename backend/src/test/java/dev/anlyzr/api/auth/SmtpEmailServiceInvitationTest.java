package dev.anlyzr.api.auth;

import dev.anlyzr.config.EmailProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@ExtendWith(OutputCaptureExtension.class)
class SmtpEmailServiceInvitationTest {
    private static final String LINK = "http://localhost:5173/team/invite#token=local-secret";

    @Test
    void consoleAdapterReportsSimulationWithoutInvitationSecretsInDevelopment(CapturedOutput output) {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "console");

        new SmtpEmailService(properties, new MockEnvironment())
                .sendTeamInvitationEmail("member@example.test", "Owner", LINK);

        assertThat(output).contains("Team invitation delivery simulated; no message was sent.");
        assertThat(output).doesNotContain("member@example.test", LINK, "local-secret");
    }

    @Test
    void consoleAdapterIsBlockedInProductionWithoutLoggingSecret(CapturedOutput output) {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "console");
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");

        assertThatThrownBy(() -> new SmtpEmailService(properties, environment)
                .sendTeamInvitationEmail("member@example.test", "Owner", LINK))
                .isInstanceOf(IllegalStateException.class);
        assertThat(output).doesNotContain(LINK);
    }

    @Test
    void productionSmtpStatusRequiresExplicitHostAndCredentials() {
        EmailProperties properties = new EmailProperties();
        ReflectionTestUtils.setField(properties, "provider", "smtp");
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles("prod");
        SmtpEmailService service = new SmtpEmailService(properties, environment);

        assertThat(service.getOutreachProviderStatus()).isEqualTo(EmailService.OutreachProviderStatus.BLOCKED_EXTERNAL);
        ReflectionTestUtils.setField(properties, "host", "smtp.example.test");
        assertThat(service.getOutreachProviderStatus()).isEqualTo(EmailService.OutreachProviderStatus.BLOCKED_EXTERNAL);
        ReflectionTestUtils.setField(properties, "username", "sender");
        ReflectionTestUtils.setField(properties, "password", "secret");
        assertThat(service.getOutreachProviderStatus()).isEqualTo(EmailService.OutreachProviderStatus.SMTP_READY);
    }
}
