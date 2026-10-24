package dev.anlyzr.controlplane;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Deterministic local provider for validation board tasks.
 * Generates rich adversarial critique tasks (prosecutor attack, defender argument, judge verdict,
 * customer advocate analysis) without requiring OpenAI API keys or external services.
 *
 * Strict invariant: AI outputs are always tagged as speculative AI hypotheses or adversarial challenges,
 * NEVER conflated with verified real-world evidence.
 */
@Component
@Conditional(LocalBoardTaskProvider.LocalProviderCondition.class)
public class LocalBoardTaskProvider implements BoardTaskProvider {

    public static class LocalProviderCondition implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            String[] activeProfiles = context.getEnvironment().getActiveProfiles();
            for (String profile : activeProfiles) {
                if ("prod".equalsIgnoreCase(profile) || "production".equalsIgnoreCase(profile)) {
                    return false; // Fail-closed: Local/mock provider CANNOT run in production
                }
            }
            String provider = context.getEnvironment().getProperty("anlyzr.board.provider", "local").trim().toLowerCase();
            return "local".equals(provider) || "test".equals(provider);
        }
    }

    @Override
    public ProviderResult execute(String role, String idea, String targetCustomer, TaskContext context) throws BoardProviderException {
        String safeIdea = (idea != null && !idea.isBlank()) ? idea.trim() : "Untitled business concept";
        String safeTarget = (targetCustomer != null && !targetCustomer.isBlank()) ? targetCustomer.trim() : "Target market";

        ValidationBoardService.Result result = switch (role.toLowerCase()) {
            case "prosecutor" -> buildProsecutorResult(safeIdea, safeTarget);
            case "defender" -> buildDefenderResult(safeIdea, safeTarget);
            case "judge" -> buildJudgeResult(safeIdea, safeTarget);
            case "icp_investigator", "customer_advocate" -> buildCustomerAdvocateResult(safeIdea, safeTarget);
            case "problem_investigator" -> buildProblemInvestigatorResult(safeIdea, safeTarget);
            case "market_investigator" -> buildMarketInvestigatorResult(safeIdea, safeTarget);
            case "competitive_investigator" -> buildCompetitiveInvestigatorResult(safeIdea, safeTarget);
            case "distribution_investigator" -> buildDistributionInvestigatorResult(safeIdea, safeTarget);
            case "economics_investigator" -> buildEconomicsInvestigatorResult(safeIdea, safeTarget);
            case "experiment_designer" -> buildExperimentDesignerResult(safeIdea, safeTarget);
            default -> buildDefaultInvestigatorResult(role, safeIdea, safeTarget);
        };

        if (context != null) {
            String summary = result.summary() + " [Local simulation] Goal: " + context.goal()
                    + ". Iteration " + context.iteration() + " of " + context.maxIterations()
                    + ". Constraints: " + (context.constraints() == null ? "none" : context.constraints());
            for (Conclusion previous : context.priorConclusions())
                summary += "\nPrior " + previous.role() + ": " + previous.summary();
            result = new ValidationBoardService.Result(summary, result.claims(), result.evidence(), result.arguments(),
                    result.criticalAssumptions(), result.experiments());
        }
        // Deterministic usage metrics
        ValidationBoardService.Usage usage = new ValidationBoardService.Usage(180, 240, 42);
        return new ProviderResult(result, usage);
    }

    private ValidationBoardService.Result buildProsecutorResult(String idea, String target) {
        String summary = "[Adversarial Challenge] Fatal Mortality Risks: " + idea + " faces severe friction from customer inertia, high blended CAC, and absence of proprietary switching moats.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_pros_1", "[Adversarial Challenge] Idea addresses a low-urgency 'vitamin' rather than a high-priority mission-critical bottleneck.", "adversarial", 75),
            new ValidationBoardService.ClaimInput("c_pros_2", "[Adversarial Challenge] Acquisition costs through standard marketing channels will outpace customer lifetime value.", "adversarial", 65)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_pros_1", "[Candidate AI Inference] Existing workflows rely on free workarounds that customers tolerate without an urgent mandate to change.", "risk", "high", "", "", ""),
            new ValidationBoardService.EvidenceInput("c_pros_2", "[Candidate AI Inference] Direct outreach fatigue in " + target + " drives paid acquisition conversion below viable SaaS thresholds.", "risk", "medium", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Customer inertia is formidable: " + target + " will default to existing habits over migrating to " + idea + ".", "open", List.of("c_pros_1")),
            new ValidationBoardService.ArgumentInput("attack", "CAC will outstrip first-year gross profit before distribution network effects can be established.", "open", List.of("c_pros_2")),
            new ValidationBoardService.ArgumentInput("attack", "Lack of proprietary structural data moat exposes the product to swift replication by incumbents.", "open", List.of())
        );
        List<String> assumptions = List.of(
            "[AI Hypothesis] Customers will incur significant behavioral friction to adopt an unproven alternative.",
            "[AI Hypothesis] The problem is pressing enough that buyers will allocate net-new software budget this fiscal year."
        );
        List<ValidationBoardService.ExperimentInput> exps = List.of(
            new ValidationBoardService.ExperimentInput("preorder_test", "10 paid pilot deposits within 14 business days", "Paid pilot pre-sale to 40 interviewed prospects", target, "paid_preorders", ">= 10 signed pilots")
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, assumptions, exps);
    }

    private ValidationBoardService.Result buildDefenderResult(String idea, String target) {
        String summary = "[Key Defenses & Rebuttals] Vertical Specialization Moat: " + idea + " delivers concentrated workflow leverage for " + target + ", unlocking defensible pricing and viral expansion.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_def_1", "[Defensive Assumption] Concentrated vertical integration produces 5x workflow acceleration over generic incumbents.", "defense", 70),
            new ValidationBoardService.ClaimInput("c_def_2", "[Defensive Assumption] Word-of-mouth referral velocity within " + target + " will compress blended CAC.", "defense", 60)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_def_1", "[Candidate AI Inference] Specialized domain rules in this niche are poorly served by horizontal incumbent platforms.", "strength", "moderate", "", "", ""),
            new ValidationBoardService.EvidenceInput("c_def_2", "[Candidate AI Inference] Niche community concentration enables highly targeted, low-cost organic discovery loops.", "strength", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("defense", "Vertical workflow specialization provides distinct utility that horizontal generalist tools cannot match.", "open", List.of("c_def_1")),
            new ValidationBoardService.ArgumentInput("defense", "Deep user data integration produces compounding switching costs and superior long-term net revenue retention.", "open", List.of("c_def_1")),
            new ValidationBoardService.ArgumentInput("defense", "Peer recommendations in " + target + " will create a defensible organic distribution flywheel.", "open", List.of("c_def_2"))
        );
        List<String> assumptions = List.of(
            "[AI Hypothesis] Domain-specific tailored automation outweighs the friction of adopting a standalone tool.",
            "[AI Hypothesis] Early adopters will act as active champions within their professional cohorts."
        );
        List<ValidationBoardService.ExperimentInput> exps = List.of(
            new ValidationBoardService.ExperimentInput("workflow_time_test", "Prototype workflow completion cuts baseline task time by >70%", "Usability study comparing manual vs automated workflow", target, "efficiency_gain", ">= 70% time saved")
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, assumptions, exps);
    }

    private ValidationBoardService.Result buildJudgeResult(String idea, String target) {
        String summary = "[Judicial Recommendation] Adversarial Stress-Test Ruling: Do not proceed with full software build. Validate willingness-to-pay and customer inertia via non-refundable pre-orders first.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_jdg_1", "[Adjudication Ruling] The prosecutor's inertia attack is substantiated; defender's 5x efficiency thesis requires empirical proof.", "ruling", 80)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_jdg_1", "[Candidate AI Inference] Synthetic multi-agent consensus indicates high mortality risk from unverified buyer willingness-to-pay.", "ruling", "strong", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("verdict", "Judicial Ruling: Conditional Go/No-Go gate. Freeze code development until 5 signed LOIs or pilot deposits are collected.", "open", List.of("c_jdg_1")),
            new ValidationBoardService.ArgumentInput("verdict", "Crucial Validation Requirement: Measure actual customer sacrifice (monetary commitment or high-effort onboarding) to defeat the prosecutor's inertia challenge.", "open", List.of("c_jdg_1"))
        );
        List<String> assumptions = List.of(
            "[AI Hypothesis] Founder will respect the empirical gating criteria before committing capital to backend engineering."
        );
        List<ValidationBoardService.ExperimentInput> exps = List.of(
            new ValidationBoardService.ExperimentInput("concierge_pilot", "Deliver concierge service to 3 test buyers to confirm retention and referral readiness", "Concierge MVP manually executing core promised outcomes", target, "paid_retention", "100% pilot completion with renewal intent")
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, assumptions, exps);
    }

    private ValidationBoardService.Result buildCustomerAdvocateResult(String idea, String target) {
        String summary = "[Customer Advocate Analysis] Critical Unknowns in Buyer Psychology: Unresolved discrepancies between end-user desire, economic buyer sign-off, and habit friction.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_adv_1", "[AI Hypothesis] End-users experience daily friction but lack discretionary budget to procure software.", "customer", 65),
            new ValidationBoardService.ClaimInput("c_adv_2", "[AI Hypothesis] Switching to " + idea + " disrupts adjacent organizational workflows, creating hidden organizational friction.", "customer", 55)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_adv_1", "[Candidate AI Inference] In target organizations within " + target + ", software purchases above $100/mo require formal department-head approval.", "customer", "moderate", "", "", ""),
            new ValidationBoardService.EvidenceInput("c_adv_2", "[Candidate AI Inference] Operators frequently resist tools that introduce new logging or configuration requirements.", "customer", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("unknown", "Who specifically holds the discretionary budget to authorize " + idea + " in " + target + "?", "open", List.of("c_adv_1")),
            new ValidationBoardService.ArgumentInput("unknown", "What exact workflow event triggers an urgent search for a replacement tool versus sticking to spreadsheets?", "open", List.of("c_adv_2")),
            new ValidationBoardService.ArgumentInput("unknown", "What is the true switching cost in user training time and migration of historical records?", "open", List.of())
        );
        List<String> assumptions = List.of(
            "[AI Hypothesis] Department buyers view this pain point as an urgent operational priority rather than minor overhead.",
            "[AI Hypothesis] End-users will advocate upwards for budget approval."
        );
        List<ValidationBoardService.ExperimentInput> exps = List.of(
            new ValidationBoardService.ExperimentInput("budget_discovery_interview", "Identify exact purchasing criteria and budget owner in 10 target organizations", "Targeted customer discovery interviews focused strictly on procurement mechanics", target, "budget_identified", ">= 7 verified budget owners")
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, assumptions, exps);
    }

    private ValidationBoardService.Result buildProblemInvestigatorResult(String idea, String target) {
        String summary = "[Problem Investigation] Pain Severity Audit: Assessing whether " + idea + " solves a top-3 urgent priority for " + target + ".";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_prob_1", "[AI Hypothesis] Pain intensity is acute only during peak operational cycles, resulting in seasonal churn vulnerability.", "problem", 50)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_prob_1", "[Candidate AI Inference] Workflow urgency peaks intermittently; offseason engagement tends to drop significantly.", "risk", "medium", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Problem frequency may be too episodic to justify continuous monthly recurring software subscription fees.", "open", List.of("c_prob_1"))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] The problem recurs with sufficient frequency to support continuous software licensing."), List.of());
    }

    private ValidationBoardService.Result buildMarketInvestigatorResult(String idea, String target) {
        String summary = "[Market Investigation] TAM & Growth Ceiling: Sizing serviceable obtainable market and velocity of customer segment expansion.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_mkt_1", "[AI Hypothesis] Addressable niche in " + target + " exhibits high concentration, capping autonomous inbound pipeline.", "market", 55)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_mkt_1", "[Candidate AI Inference] Specialized vertical limits volume-based self-serve signups, necessitating higher contract value per logo.", "market", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Compressed niche volume requires immediate expansion into adjacent verticals to hit venture-scale benchmarks.", "open", List.of("c_mkt_1"))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Account values can scale via tier expansion or transaction usage fees."), List.of());
    }

    private ValidationBoardService.Result buildCompetitiveInvestigatorResult(String idea, String target) {
        String summary = "[Competitive Investigation] Incumbent Moats: Analyzing risk of fast-follower commoditization and incumbent bundling.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_comp_1", "[AI Hypothesis] Core incumbents already possess the user relationship and can add basic workflow features at zero marginal price.", "competition", 65)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_comp_1", "[Candidate AI Inference] Incumbents offer complementary workflow features within their existing enterprise suite.", "competition", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Incumbent platform bundling lowers customer perceived ROI of purchasing an unbundled point solution.", "open", List.of("c_comp_1"))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Incumbents are too slow or generic to match specialized workflow fidelity."), List.of());
    }

    private ValidationBoardService.Result buildDistributionInvestigatorResult(String idea, String target) {
        String summary = "[Distribution Investigation] Channel Viability: Evaluating repeatability of acquisition channels and outbound resistance.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_dist_1", "[AI Hypothesis] Organic acquisition in " + target + " is slow; outbound cold campaigns experience declining response rates.", "distribution", 60)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_dist_1", "[Candidate AI Inference] Buyer fatigue with automated outbound messaging demands relationship-driven sales tactics.", "distribution", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Channel efficiency risks deteriorating before reaching product-market fit velocity.", "open", List.of("c_dist_1"))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Content authority or founder-led community channels can bypass paid CAC inflation."), List.of());
    }

    private ValidationBoardService.Result buildEconomicsInvestigatorResult(String idea, String target) {
        String summary = "[Economics Investigation] Unit Margin Health: Auditing gross margins, support intensity, and third-party inference overhead.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_econ_1", "[AI Hypothesis] High onboarding support requirements and third-party API dependencies constrain gross margins below 75%.", "economics", 50)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_econ_1", "[Candidate AI Inference] Early bespoke implementations consume significant founder and customer-success hours.", "economics", "moderate", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("attack", "Services-heavy onboarding threatens software-like operating leverage in the early growth phase.", "open", List.of("c_econ_1"))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Productized self-onboarding will replace manual onboarding within 3 customer cohorts."), List.of());
    }

    private ValidationBoardService.Result buildExperimentDesignerResult(String idea, String target) {
        String summary = "[Experiment Protocol] Falsification Strategy: Prescribing 3 sequential empirical tests to resolve adversarial challenges before engineering.";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_exp_1", "[AI Hypothesis] Rapid landing page and deposit tests will conclusively validate commercial demand within 10 days.", "validation", 85)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_exp_1", "[Candidate AI Inference] Evidence from financial transactions provides the only definitive disproof of customer inertia.", "evidence", "strong", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("defense", "Empirical experimentation isolates risk and preserves capital by testing demand before product development.", "open", List.of("c_exp_1"))
        );
        List<ValidationBoardService.ExperimentInput> exps = List.of(
            new ValidationBoardService.ExperimentInput("smoke_test", "15% email signup rate on prototype landing page", "Targeted value proposition landing page", target, "signup_rate", ">= 15%"),
            new ValidationBoardService.ExperimentInput("paid_deposit", "5 signed letters of intent with refundable deposit", "Direct outreach offering priority pilot access", target, "deposit_count", ">= 5 deposits")
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Real user actions will confirm or falsify the core thesis within 2 weeks."), exps);
    }

    private ValidationBoardService.Result buildDefaultInvestigatorResult(String role, String idea, String target) {
        String summary = "[Investigation: " + role + "] Analysis for " + idea + " targeting " + target + ".";
        List<ValidationBoardService.ClaimInput> claims = List.of(
            new ValidationBoardService.ClaimInput("c_def_" + role, "[AI Hypothesis] Investigation into " + role + " reveals critical unverified assumptions.", "investigation", 50)
        );
        List<ValidationBoardService.EvidenceInput> evidence = List.of(
            new ValidationBoardService.EvidenceInput("c_def_" + role, "[Candidate AI Inference] Preliminary synthetic analysis requires empirical customer validation.", "risk", "medium", "", "", "")
        );
        List<ValidationBoardService.ArgumentInput> args = List.of(
            new ValidationBoardService.ArgumentInput("unknown", "Unverified factor identified during " + role + " review.", "open", List.of("c_def_" + role))
        );
        return new ValidationBoardService.Result(summary, claims, evidence, args, List.of("[AI Hypothesis] Role-specific assumptions require field verification."), List.of());
    }
}
