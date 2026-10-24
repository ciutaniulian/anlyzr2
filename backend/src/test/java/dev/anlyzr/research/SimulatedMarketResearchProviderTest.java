package dev.anlyzr.research;

import dev.anlyzr.domain.evidence.Claim;
import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.Source;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SimulatedMarketResearchProviderTest {

    private final SimulatedMarketResearchProvider provider = new SimulatedMarketResearchProvider();

    @Test
    @DisplayName("generateSimulation strictly enforces synthetic provenance and zero fabricated URLs")
    void testSyntheticProvenanceAndZeroFabrication() {
        Project project = new Project();
        project.setId("proj-sim-1");
        project.setName("SaaS Metric Tracker");
        project.setTargetCustomer("Early-stage DevTool Founders");
        project.setOriginalIdea("Real-time metric telemetry for developer tools.");

        SimulatedMarketResearchProvider.SimulationResult result = provider.generateSimulation(project, "pricing friction");

        assertThat(result.sources()).isNotEmpty();
        Source source = result.sources().get(0);

        // Invariant 1: Status must be explicitly synthetic
        assertThat(source.getStatus()).isEqualTo("synthetic");

        // Invariant 2: URL must be null (NEVER fabricated fake external URLs)
        assertThat(source.getUrl()).isNull();

        // Invariant 3: Publisher explicitly reflects simulation engine
        assertThat(source.getPublisher()).isEqualTo("Anlyzr Market Simulation Engine (Offline Fallback)");
        assertThat(source.getNote()).contains("Live query simulation fallback activated");

        // Invariant 4: Claims and Evidence must have synthetic provenance
        assertThat(result.claims()).isNotEmpty();
        for (Claim claim : result.claims()) {
            assertThat(claim.getStatus()).isEqualTo("synthetic");
            assertThat(claim.getProjectId()).isEqualTo("proj-sim-1");
        }

        assertThat(result.evidence()).isNotEmpty();
        for (Evidence evidence : result.evidence()) {
            assertThat(evidence.getStatus()).isEqualTo("synthetic");
            assertThat(evidence.getProjectId()).isEqualTo("proj-sim-1");
            assertThat(evidence.getDimension()).isIn("customer_problem", "demand", "willingness_to_pay");
        }

        // Signals & Unresolved Questions
        assertThat(result.signals()).isNotEmpty();
        assertThat(result.unresolvedQuestions()).isNotEmpty();
        assertThat(result.disclaimer()).contains("Live query simulation fallback activated");
    }
}
