package dev.anlyzr.mcp;

import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import dev.anlyzr.api.project.ProjectDtos.CreateHypothesisReq;
import dev.anlyzr.api.project.ProjectDtos.ProjectDraftReq;
import dev.anlyzr.api.project.ProjectDtos.UpdateHypothesisReq;
import dev.anlyzr.api.project.ProjectDtos.UpdateProjectReq;
import dev.anlyzr.api.project.ProjectService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Creates the project and its initial hypotheses as one durable operation. */
@Service
public class McpIdeaCreationService {
    public static final int MAX_CUSTOM_HYPOTHESES = 8;
    public static final int MAX_HYPOTHESIS_TEXT_LENGTH = 500;

    private static final Map<String, String> ALLOWED_CATEGORIES = Map.ofEntries(
            Map.entry("problem", "problem"),
            Map.entry("customer", "customer"),
            Map.entry("customer_problem", "customer_problem"),
            Map.entry("distribution", "distribution"),
            Map.entry("channel", "channel"),
            Map.entry("acquisition", "acquisition"),
            Map.entry("monetization", "monetization"),
            Map.entry("willingness_to_pay", "willingness_to_pay"),
            Map.entry("feasibility", "feasibility"),
            Map.entry("differentiation", "differentiation"),
            Map.entry("demand", "demand"),
            Map.entry("positioning", "positioning"),
            Map.entry("market", "market"),
            Map.entry("risk", "risk")
    );

    private static final Set<String> ALLOWED_RISK_LEVELS = Set.of("critical", "high", "medium", "low");

    public record HypothesisDraft(
            String category,
            String statement,
            String unresolvedQuestion,
            String riskLevel
    ) {
        public HypothesisDraft(String category, String statement, String unresolvedQuestion) {
            this(category, statement, unresolvedQuestion, "high");
        }
    }

    private final ProjectService projects;

    public McpIdeaCreationService(ProjectService projects) {
        this.projects = projects;
    }

    @Transactional
    public BusinessProjectDto create(String userId, String name, String originalIdea,
                                     String targetCustomer, String category) {
        return create(userId, name, originalIdea, targetCustomer, category, null);
    }

    @Transactional
    public BusinessProjectDto create(String userId, String name, String originalIdea,
                                     String targetCustomer, String category,
                                     List<HypothesisDraft> customHypotheses) {
        List<HypothesisDraft> validatedCustom = validateAndNormalizeHypotheses(customHypotheses);
        String resolvedCategory = (category != null && !category.isBlank()) ? category.trim() : "b2b_saas";

        BusinessProjectDto created = projects.createProject(userId,
                new ProjectDraftReq(originalIdea, targetCustomer, resolvedCategory));
        String resolvedTarget = !ProjectService.isGenericOrBlankAudience(targetCustomer)
                ? targetCustomer.trim()
                : (created != null && created.targetCustomer() != null ? created.targetCustomer() : "Operations & Product Lead");
        if (name != null && !name.isBlank() && created != null) {
            BusinessProjectDto updated = projects.updateProject(userId, created.id(),
                    new UpdateProjectReq(name, originalIdea, resolvedTarget, "idea"));
            if (updated != null) {
                created = updated;
            }
        }
        if (created == null) {
            return null;
        }

        List<HypothesisDraft> hypothesesToPersist = !validatedCustom.isEmpty()
                ? validatedCustom
                : generateDomainFallbackHypotheses(originalIdea, resolvedTarget, resolvedCategory);

        int highestRiskIndex = findHighestRiskIndex(hypothesesToPersist);
        boolean hasExistingInitial = created.hypotheses() != null && !created.hypotheses().isEmpty();

        for (int i = 0; i < hypothesesToPersist.size(); i++) {
            HypothesisDraft draft = hypothesesToPersist.get(i);
            boolean isRiskiest = (i == highestRiskIndex);
            String riskRationale = draft.riskLevel() != null
                    ? "Risk level: " + draft.riskLevel() + " (" + draft.category() + ")"
                    : null;

            if (i == 0 && hasExistingInitial) {
                String existingId = created.hypotheses().get(0).id();
                projects.updateHypothesis(userId, created.id(), existingId, new UpdateHypothesisReq(
                        draft.category(),
                        draft.statement(),
                        resolvedTarget,
                        draft.unresolvedQuestion(),
                        "untested"
                ));
            } else {
                projects.createHypothesis(userId, created.id(), new CreateHypothesisReq(
                        draft.category(),
                        draft.statement(),
                        resolvedTarget,
                        draft.unresolvedQuestion(),
                        "untested",
                        isRiskiest,
                        riskRationale
                ));
            }
        }
        return projects.getProject(userId, created.id());
    }

    public static List<HypothesisDraft> validateAndNormalizeHypotheses(List<HypothesisDraft> customHypotheses) {
        if (customHypotheses == null || customHypotheses.isEmpty()) {
            return List.of();
        }
        if (customHypotheses.size() > MAX_CUSTOM_HYPOTHESES) {
            throw new McpInvalidParamsException("Too many hypotheses: maximum " + MAX_CUSTOM_HYPOTHESES
                    + " allowed, received " + customHypotheses.size());
        }
        List<HypothesisDraft> normalized = new ArrayList<>(customHypotheses.size());
        for (int i = 0; i < customHypotheses.size(); i++) {
            HypothesisDraft item = customHypotheses.get(i);
            if (item == null) {
                throw new McpInvalidParamsException("Hypothesis at index " + i + " must not be null");
            }
            String category = normalizeCategory(item.category());
            String statement = requireBoundedText(item.statement(), "statement", i);
            String question = requireBoundedText(item.unresolvedQuestion(), "unresolvedQuestion", i);
            String riskLevel = normalizeRiskLevel(item.riskLevel(), i);
            normalized.add(new HypothesisDraft(category, statement, question, riskLevel));
        }
        return List.copyOf(normalized);
    }

    public static String normalizeCategory(String rawCategory) {
        if (rawCategory == null || rawCategory.isBlank()) {
            throw new McpInvalidParamsException("Hypothesis category is required");
        }
        String key = rawCategory.trim().toLowerCase(Locale.ROOT).replaceAll("[\\s-]+", "_");
        String canonical = ALLOWED_CATEGORIES.get(key);
        if (canonical == null) {
            throw new McpInvalidParamsException("Invalid hypothesis category '" + rawCategory
                    + "'. Allowed categories: Problem, Customer, Distribution, Monetization, Feasibility, demand, differentiation, willingness_to_pay, channel");
        }
        return canonical;
    }

    private static String requireBoundedText(String value, String fieldName, int index) {
        if (value == null || value.isBlank()) {
            throw new McpInvalidParamsException("Hypothesis " + fieldName + " at index " + index + " is required");
        }
        String trimmed = value.trim();
        if (trimmed.length() > MAX_HYPOTHESIS_TEXT_LENGTH) {
            throw new McpInvalidParamsException("Hypothesis " + fieldName + " at index " + index
                    + " exceeds maximum length of " + MAX_HYPOTHESIS_TEXT_LENGTH + " characters");
        }
        return trimmed;
    }

    private static String normalizeRiskLevel(String rawRiskLevel, int index) {
        if (rawRiskLevel == null || rawRiskLevel.isBlank()) {
            return "high";
        }
        String normalized = rawRiskLevel.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_RISK_LEVELS.contains(normalized)) {
            throw new McpInvalidParamsException("Invalid hypothesis riskLevel '" + rawRiskLevel + "' at index " + index
                    + ". Allowed values: critical, high, medium, low");
        }
        return normalized;
    }

    private static int findHighestRiskIndex(List<HypothesisDraft> drafts) {
        int bestIdx = 0;
        int bestRank = -1;
        for (int i = 0; i < drafts.size(); i++) {
            String risk = drafts.get(i).riskLevel();
            int rank = "critical".equals(risk) ? 3 : "high".equals(risk) ? 2 : "medium".equals(risk) ? 1 : 0;
            if (rank > bestRank) {
                bestRank = rank;
                bestIdx = i;
            }
        }
        return bestIdx;
    }

    public static List<HypothesisDraft> generateDomainFallbackHypotheses(
            String originalIdea, String targetCustomer, String businessCategory) {
        String ideaSnippet = clipText(originalIdea != null && !originalIdea.isBlank()
                ? originalIdea.trim().replaceAll("\\s+", " ")
                : "this workflow solution", 130);
        String targetSnippet = clipText(targetCustomer != null && !targetCustomer.isBlank()
                ? targetCustomer.trim().replaceAll("\\s+", " ")
                : "Operations & Product Lead", 80);
        String normCat = businessCategory != null ? businessCategory.trim().toLowerCase(Locale.ROOT) : "b2b_saas";

        String priceAnchor;
        String wtpThreshold;
        String channelMechanism;
        String channelThreshold;
        String switchingThreshold;

        if (normCat.contains("developer") || normCat.contains("devtools") || normCat.contains("api")) {
            priceAnchor = "$49-$199/month per active engineering seat or usage tier";
            wtpThreshold = ">= 3 of 10 engineering leads commit to a paid team pilot within 14 days";
            channelMechanism = "developer documentation, CLI/GitHub workflows, and technical smoke-test pages";
            channelThreshold = ">= 12% CTA conversion across at least 50 targeted developer visitors";
            switchingThreshold = "cuts manual debugging or integration setup time by >= 40% in a 15-minute benchmark";
        } else if (normCat.contains("marketplace") || normCat.contains("platform")) {
            priceAnchor = "a 10%-15% transaction take-rate or recurring listing fee";
            wtpThreshold = ">= 15 supply-side providers and >= 30 demand-side buyers complete a matched transaction within 14 days";
            channelMechanism = "direct supply-side onboarding paired with vertical landing page demand capture";
            channelThreshold = ">= 12% buyer signup conversion across >= 50 visitors and >= 20% supplier activation";
            switchingThreshold = "reduces time-to-match or transaction friction by >= 50% compared to manual broker/directory workflows";
        } else if (normCat.contains("consumer") || normCat.contains("b2c")) {
            priceAnchor = "$15-$29/month self-serve subscription";
            wtpThreshold = ">= 4% paid checkout or waitlist deposit conversion across >= 100 targeted visitors";
            channelMechanism = "niche community distribution and smoke-test landing page acquisition";
            channelThreshold = ">= 12% landing page CTA conversion rate across at least 75 targeted visitors";
            switchingThreshold = "delivers an immediate first-session outcome in under 3 minutes without manual setup";
        } else {
            priceAnchor = "$150-$500/month B2B subscription";
            wtpThreshold = ">= 3 of 10 qualified buyers sign a paid pilot LOI or deposit within 14 days";
            channelMechanism = "targeted B2B outbound and vertical smoke-test landing pages";
            channelThreshold = ">= 10% landing page CTA conversion across >= 50 visitors or >= 15% positive reply rate across 30 prospects";
            switchingThreshold = "eliminates >= 4 hours/week of manual operational overhead within the first 14 days";
        }

        HypothesisDraft problemHyp = new HypothesisDraft(
                "problem",
                clipText("For " + targetSnippet + " (" + normCat + "), the operational bottleneck addressed by \""
                        + ideaSnippet + "\" recurs weekly and is ranked a top-3 urgent priority by >= 60% of interviewed buyers.",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                clipText("Falsification threshold: In 10 structured discovery interviews with " + targetSnippet
                        + ", do at least 6 confirm they currently lose >= 4 hours/week or dedicated budget to the problem behind \""
                        + ideaSnippet + "\"?",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                "critical"
        );

        HypothesisDraft feasibilityHyp = new HypothesisDraft(
                "differentiation",
                clipText(targetSnippet + " will replace their current workflow with \"" + ideaSnippet
                        + "\" because it " + switchingThreshold + ".",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                clipText("Falsification threshold: When evaluating a smoke-test walkthrough of \"" + ideaSnippet
                        + "\", do >= 10% of " + targetSnippet + " evaluators (minimum sample 50) choose it over their existing workaround?",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                "high"
        );

        HypothesisDraft monetizationHyp = new HypothesisDraft(
                "willingness_to_pay",
                clipText(targetSnippet + " have budget authority to pay " + priceAnchor + " for \""
                        + ideaSnippet + "\" (" + wtpThreshold + ").",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                clipText("Falsification threshold: Will " + targetSnippet + " meet " + wtpThreshold
                        + " when presented with a priced pilot offer for \"" + ideaSnippet + "\" at " + priceAnchor + "?",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                "high"
        );

        HypothesisDraft distributionHyp = new HypothesisDraft(
                "distribution",
                clipText(targetSnippet + " can be repeatably reached for \"" + ideaSnippet + "\" via "
                        + channelMechanism + " achieving " + channelThreshold + ".",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                clipText("Falsification threshold: Does a live smoke test of \"" + ideaSnippet + "\" targeting "
                        + targetSnippet + " achieve " + channelThreshold + "?",
                        MAX_HYPOTHESIS_TEXT_LENGTH),
                "medium"
        );

        return List.of(problemHyp, feasibilityHyp, monetizationHyp, distributionHyp);
    }

    private static String clipText(String text, int maxLen) {
        if (text == null) return "";
        String cleaned = text.trim();
        if (cleaned.length() <= maxLen) return cleaned;
        return cleaned.substring(0, maxLen - 3).trim() + "...";
    }
}

