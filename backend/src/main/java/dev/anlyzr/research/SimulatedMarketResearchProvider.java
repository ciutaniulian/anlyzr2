package dev.anlyzr.research;

import dev.anlyzr.domain.evidence.Claim;
import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.Source;
import dev.anlyzr.domain.project.Project;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Component
public class SimulatedMarketResearchProvider {

    public record SimulationResult(
            List<Source> sources,
            List<Claim> claims,
            List<Evidence> evidence,
            String disclaimer,
            List<String> signals,
            List<String> unresolvedQuestions
    ) {}

    public SimulationResult generateSimulation(Project project, String focus) {
        String targetCustomer = (project.getTargetCustomer() != null && !project.getTargetCustomer().isBlank())
                ? project.getTargetCustomer()
                : "Target ICP";
        String projectName = project.getName() != null ? project.getName() : "Venture Concept";
        String focusNote = (focus != null && !focus.isBlank()) ? " Focus: " + focus + "." : "";

        List<Source> sources = new ArrayList<>();
        List<Claim> claims = new ArrayList<>();
        List<Evidence> evidenceList = new ArrayList<>();

        // 1. Core Source with explicit synthetic provenance
        Source source = new Source();
        source.setProjectId(project.getId());
        source.setTitle("Synthetic Market Synthesis: " + targetCustomer);
        source.setType("market_report");
        source.setPublisher("Anlyzr Market Simulation Engine (Offline Fallback)");
        source.setUrl(null); // Never fabricate URLs!
        source.setStatus("synthetic");
        source.setNote("Live query simulation fallback activated: external API key unconfigured or network offline. " +
                "Findings generated from structured domain ontology." + focusNote + " Not verified empirical proof.");
        source.setCapturedAt(Instant.now());
        sources.add(source);

        // 2. Claim 1: Customer Problem
        Claim claim1 = new Claim();
        claim1.setProjectId(project.getId());
        claim1.setText("Simulated market signals indicate acute workflow friction and high tool fragmentation for " + targetCustomer + ".");
        claim1.setAssumptionType("customer_problem");
        claim1.setConfidence(60);
        claim1.setStatus("synthetic");
        claims.add(claim1);

        Evidence evidence1 = new Evidence();
        evidence1.setProjectId(project.getId());
        evidence1.setSummary("Generative research identified workflow fragmentation and willingness-to-pilot signals for " + targetCustomer + ".");
        evidence1.setStatus("synthetic");
        evidence1.setStrength("medium");
        evidence1.setDimension("customer_problem");
        evidence1.setCapturedAt(Instant.now());
        evidenceList.add(evidence1);

        // 3. Claim 2: Demand & Market Dynamics
        Claim claim2 = new Claim();
        claim2.setProjectId(project.getId());
        claim2.setText("Target buyers in " + targetCustomer + " segment actively seek automated solutions but exhibit hesitation around integration overhead.");
        claim2.setAssumptionType("demand");
        claim2.setConfidence(55);
        claim2.setStatus("synthetic");
        claims.add(claim2);

        Evidence evidence2 = new Evidence();
        evidence2.setProjectId(project.getId());
        evidence2.setSummary("Category benchmarks indicate steady organic search volume for workflow optimization among " + targetCustomer + ".");
        evidence2.setStatus("synthetic");
        evidence2.setStrength("medium");
        evidence2.setDimension("demand");
        evidence2.setCapturedAt(Instant.now());
        evidenceList.add(evidence2);

        // 4. Claim 3: Willingness to Pay
        Claim claim3 = new Claim();
        claim3.setProjectId(project.getId());
        claim3.setText("Budget allocation among " + targetCustomer + " requires clear ROI demonstration before annual contract commitment.");
        claim3.setAssumptionType("willingness_to_pay");
        claim3.setConfidence(50);
        claim3.setStatus("synthetic");
        claims.add(claim3);

        Evidence evidence3 = new Evidence();
        evidence3.setProjectId(project.getId());
        evidence3.setSummary("Pricing elasticity models suggest pilot-to-subscription conversion yields optimal retention for " + projectName + ".");
        evidence3.setStatus("synthetic");
        evidence3.setStrength("medium");
        evidence3.setDimension("willingness_to_pay");
        evidence3.setCapturedAt(Instant.now());
        evidenceList.add(evidence3);

        List<String> signals = List.of(
                "High fragmentation among existing market solutions for " + targetCustomer + ".",
                "Underserved workflow friction reported in relevant practitioner communities.",
                "Price sensitivity favors transparent, recurring value-based tiers."
        );

        List<String> unresolvedQuestions = List.of(
                "What is the non-negotiable must-have workflow integration for " + targetCustomer + "?",
                "Are economic buyers willing to commit budget without an extended pilot trial?",
                "Which legacy incumbent or manual spreadsheet process is the primary alternative?"
        );

        String disclaimer = "Live query simulation fallback activated: external API key unconfigured or network offline. Findings generated from structured domain ontology.";

        return new SimulationResult(sources, claims, evidenceList, disclaimer, signals, unresolvedQuestions);
    }
}
