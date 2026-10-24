package dev.anlyzr.api.auth;

import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public deployment switches only; never exposes configuration values or credentials. */
@RestController
public class DeploymentCapabilitiesController {
    private final Environment environment;

    public DeploymentCapabilitiesController(Environment environment) {
        this.environment = environment;
    }

    public record Capabilities(boolean billingEnabled, boolean registrationEnabled, boolean emailFlowsEnabled) {}

    @GetMapping("/api/capabilities")
    public Capabilities capabilities() {
        boolean defaultEnabled = !environment.matchesProfiles("aws-test");
        return new Capabilities(
                environment.getProperty("anlyzr.billing.enabled", Boolean.class, defaultEnabled),
                environment.getProperty("anlyzr.auth.registration-enabled", Boolean.class, defaultEnabled),
                environment.getProperty("anlyzr.auth.email-flows-enabled", Boolean.class, defaultEnabled));
    }
}
