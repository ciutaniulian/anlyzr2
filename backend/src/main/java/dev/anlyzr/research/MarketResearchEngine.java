package dev.anlyzr.research;

import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.net.URI;
import java.time.Instant;
import java.util.*;

@Service
public class MarketResearchEngine {
    private static final Logger log = LoggerFactory.getLogger(MarketResearchEngine.class);

    private final TavilySearchClient tavilySearchClient;
    private final BedrockMarketResearchClient bedrockSearchClient;
    private final SimulatedMarketResearchProvider simulatedProvider;
    private final SourceRepository sourceRepository;
    private final ClaimRepository claimRepository;
    private final EvidenceRepository evidenceRepository;
    private final HypothesisRepository hypothesisRepository;
    private final HypothesisEvidenceLinkRepository linkRepository;
    private org.springframework.transaction.support.TransactionTemplate transactionTemplate;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private dev.anlyzr.observability.OperationalMetricsService metrics;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setTransactionTemplate(org.springframework.transaction.support.TransactionTemplate transactionTemplate) {
        this.transactionTemplate = transactionTemplate;
    }

    private ExecutionResult inTransaction(java.util.function.Supplier<ExecutionResult> action) {
        if (transactionTemplate != null) {
            return transactionTemplate.execute(status -> action.get());
        }
        return action.get();
    }

    public record ExecutionResult(
            String provider,
            boolean isSynthetic,
            int sourcesCount,
            int claimsCount,
            int evidenceCount,
            String summaryMessage,
            List<String> signals
    ) {}

    public MarketResearchEngine(
            TavilySearchClient tavilySearchClient,
            SimulatedMarketResearchProvider simulatedProvider,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            HypothesisRepository hypothesisRepository,
            HypothesisEvidenceLinkRepository linkRepository
    ) {
        this(tavilySearchClient, null, simulatedProvider, sourceRepository, claimRepository, evidenceRepository, hypothesisRepository, linkRepository);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public MarketResearchEngine(
            TavilySearchClient tavilySearchClient,
            @org.springframework.beans.factory.annotation.Autowired(required = false) BedrockMarketResearchClient bedrockSearchClient,
            SimulatedMarketResearchProvider simulatedProvider,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            HypothesisRepository hypothesisRepository,
            HypothesisEvidenceLinkRepository linkRepository
    ) {
        this.tavilySearchClient = tavilySearchClient;
        this.bedrockSearchClient = bedrockSearchClient;
        this.simulatedProvider = simulatedProvider;
        this.sourceRepository = sourceRepository;
        this.claimRepository = claimRepository;
        this.evidenceRepository = evidenceRepository;
        this.hypothesisRepository = hypothesisRepository;
        this.linkRepository = linkRepository;
    }

    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public ExecutionResult executeResearch(Project project, ResearchRequestDto request) {
        String requestedProvider = request != null && request.provider() != null ? request.provider().toLowerCase().trim() : "auto";
        String focus = researchFocus(project, request != null ? request.focus() : null);
        String customQuery = request != null ? request.query() : null;
        String depth = request != null ? request.depth() : "basic";

        boolean forceSimulation = Set.of("simulated", "simulation", "synthetic").contains(requestedProvider);
        if (forceSimulation) {
            return inTransaction(() -> executeSimulatedFallback(project, focus));
        }

        boolean useBedrock = "bedrock".equals(requestedProvider) ||
                (("auto".equals(requestedProvider) || "verified".equals(requestedProvider))
                        && bedrockSearchClient != null && bedrockSearchClient.isSelected());
        String query = customQuery != null && !customQuery.isBlank()
                ? customQuery.trim()
                : useBedrock
                        ? (Objects.toString(project.getTargetCustomer(), "") + " " + researchSubject(project) + " " + focus).trim()
                        : tavilySearchClient.formatQuery(project.getTargetCustomer(), researchSubject(project), focus);

        if (useBedrock) {
            Optional<BedrockMarketResearchClient.ResearchResponse> response = Optional.empty();
            try {
                if (bedrockSearchClient != null) {
                    response = bedrockSearchClient.search(query, project.getTargetCustomer(), researchSubject(project), focus);
                }
            } catch (RuntimeException e) {
                log.warn("Bedrock market research failed. Trying configured Tavily search.");
                if (metrics != null) metrics.recordAiProviderFailure();
            }
            if (response.isPresent() && response.get().results() != null
                    && response.get().results().stream().anyMatch(item -> item != null && isUsableSourceUrl(item.url()))) {
                BedrockMarketResearchClient.ResearchResponse confirmed = response.get();
                return inTransaction(() -> ingestBedrockSearchResults(project, confirmed));
            }
            if (tavilySearchClient == null || !tavilySearchClient.isConfigured()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Bedrock search failed or returned no usable citations. Tavily is not configured. No evidence was added.");
            }
        }

        Optional<TavilySearchDto.SearchResponse> responseOpt;
        try {
            responseOpt = tavilySearchClient.search(query, depth, null);
        } catch (Exception e) {
            log.warn("Live Tavily search failed for query '{}': {}", query, e.getMessage());
            if (metrics != null) metrics.recordAiProviderFailure();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Live market research is unavailable; no evidence was added");
        }
        if (responseOpt.isEmpty() || responseOpt.get().results() == null ||
                responseOpt.get().results().stream().noneMatch(item -> item != null && isUsableSourceUrl(item.url()))) {
            if (!tavilySearchClient.isConfigured()) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "External research is not configured, so no evidence was added. Enable Bedrock web search or set TAVILY_API_KEY on the backend.");
            }
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Live market research returned no usable sources; no evidence was added");
        }
        TavilySearchDto.SearchResponse confirmedLive = responseOpt.get();
        return inTransaction(() -> ingestLiveSearchResults(project, confirmedLive));
    }

    private ExecutionResult ingestBedrockSearchResults(Project project, BedrockMarketResearchClient.ResearchResponse response) {
        List<Source> ingestedSources = new ArrayList<>();
        List<Claim> ingestedClaims = new ArrayList<>();
        List<Evidence> ingestedEvidence = new ArrayList<>();
        List<String> signals = new ArrayList<>();

        var currentHypothesisOpt = hypothesisRepository.findCurrentByProjectId(project.getId());

        for (BedrockMarketResearchClient.ResearchResultItem item : response.results()) {
            if (item == null || !isUsableSourceUrl(item.url())) continue;

            String url = item.url().trim();
            String domain = extractPublisherDomain(url);
            String title = (item.title() != null && !item.title().isBlank())
                    ? item.title().trim()
                    : "Market Intelligence: " + domain;
            String snippet = item.content() != null ? item.content().trim() : "";
            String note = (item.publishedDate() != null && !item.publishedDate().isBlank())
                    ? snippet + " [Published: " + item.publishedDate().trim() + "]"
                    : snippet;

            Source source = sourceRepository.findByProjectIdAndUrl(project.getId(), url)
                    .orElseGet(() -> {
                        Source s = new Source();
                        s.setProjectId(project.getId());
                        s.setTitle(title);
                        s.setType("web_article");
                        s.setPublisher(domain);
                        s.setUrl(url);
                        s.setStatus("discovered");
                        s.setNote(note);
                        s.setCapturedAt(Instant.now());
                        return sourceRepository.save(s);
                    });
            ingestedSources.add(source);

            String dimension = classifyDimension((item.title() != null ? item.title() : "") + " " + (item.content() != null ? item.content() : ""));
            int confidence = Math.min(95, Math.max(55, (int) ((item.score() != null ? item.score() : 0.75) * 100)));

            String claimText = (item.title() != null && !item.title().isBlank())
                    ? item.title().trim() + ": " + (item.content() != null ? item.content().trim() : "")
                    : (item.content() != null ? item.content().trim() : "Market finding");
            if (claimText.length() > 500) {
                claimText = claimText.substring(0, 500);
            }

            Claim claim = new Claim();
            claim.setProjectId(project.getId());
            claim.setText(claimText);
            claim.setAssumptionType(dimension);
            claim.setConfidence(confidence);
            claim.setStatus("inferred");
            claim = claimRepository.save(claim);
            ingestedClaims.add(claim);

            Evidence evidence = new Evidence();
            evidence.setProjectId(project.getId());
            evidence.setClaimId(claim.getId());
            evidence.setSourceId(source.getId());
            evidence.setSummary(item.content() != null && !item.content().isBlank() ? item.content().trim() : claimText);
            evidence.setStatus("inferred");
            evidence.setEvidenceKind("external_research");
            evidence.setStrength(item.score() != null && item.score() > 0.8 ? "strong" : "medium");
            evidence.setDimension(dimension);
            evidence.setCapturedAt(Instant.now());
            evidence = evidenceRepository.save(evidence);
            ingestedEvidence.add(evidence);

            if (currentHypothesisOpt.isPresent()) {
                HypothesisEvidenceLink link = new HypothesisEvidenceLink();
                link.setHypothesisId(currentHypothesisOpt.get().getId());
                link.setEvidenceId(evidence.getId());
                link.setRelationship("supports");
                linkRepository.save(link);
            }

            signals.add(String.format("[%s] %s (%s)", source.getPublisher(), title, dimension));
        }

        if (response.answer() != null && !response.answer().isBlank()) {
            signals.add(0, "Bedrock Synthesis: " + response.answer().trim());
        }

        return new ExecutionResult(
                "bedrock",
                false,
                ingestedSources.size(),
                ingestedClaims.size(),
                ingestedEvidence.size(),
                String.format("Added %d AWS search citations and %d inferred evidence items; cited pages have not been independently verified.", ingestedSources.size(), ingestedEvidence.size()),
                signals
        );
    }

    private ExecutionResult ingestLiveSearchResults(Project project, TavilySearchDto.SearchResponse response) {
        List<Source> ingestedSources = new ArrayList<>();
        List<Claim> ingestedClaims = new ArrayList<>();
        List<Evidence> ingestedEvidence = new ArrayList<>();
        List<String> signals = new ArrayList<>();

        var currentHypothesisOpt = hypothesisRepository.findCurrentByProjectId(project.getId());

        for (TavilySearchDto.SearchResultItem item : response.results()) {
            if (item == null || !isUsableSourceUrl(item.url())) {
                continue;
            }

            String url = item.url().trim();
            String domain = extractPublisherDomain(url);
            String title = (item.title() != null && !item.title().isBlank())
                    ? item.title().trim()
                    : "Market Intelligence: " + domain;

            String snippet = item.content() != null ? item.content().trim() : "";
            final String note = (item.publishedDate() != null && !item.publishedDate().isBlank())
                    ? snippet + " [Published: " + item.publishedDate().trim() + "]"
                    : snippet;

            // Uniqueness check: (project_id, url)
            Source source = sourceRepository.findByProjectIdAndUrl(project.getId(), url)
                    .orElseGet(() -> {
                        Source s = new Source();
                        s.setProjectId(project.getId());
                        s.setTitle(title);
                        s.setType("web_article");
                        s.setPublisher(domain);
                        s.setUrl(url);
                        s.setStatus("retrieved");
                        s.setNote(note);
                        s.setCapturedAt(Instant.now());
                        return sourceRepository.save(s);
                    });

            ingestedSources.add(source);

            // Detect dimension and synthesize claim & evidence
            String dimension = classifyDimension(title + " " + snippet);
            int confidence = Math.min(95, Math.max(55, (int) ((item.score() != null ? item.score() : 0.75) * 100)));

            String claimText = synthesizeClaimText(title, snippet, dimension, domain);
            Claim claim = new Claim();
            claim.setProjectId(project.getId());
            claim.setText(claimText);
            claim.setAssumptionType(dimension);
            claim.setConfidence(confidence);
            claim.setStatus("inferred");
            claim = claimRepository.save(claim);
            ingestedClaims.add(claim);

            String evidenceSummary = synthesizeEvidenceSummary(snippet, domain, item.publishedDate());
            Evidence evidence = new Evidence();
            evidence.setProjectId(project.getId());
            evidence.setClaimId(claim.getId());
            evidence.setSourceId(source.getId());
            evidence.setSummary(evidenceSummary);
            evidence.setStatus("inferred");
            evidence.setEvidenceKind("external_research");
            evidence.setStrength(item.score() != null && item.score() > 0.8 ? "strong" : "medium");
            evidence.setDimension(dimension);
            evidence.setCapturedAt(Instant.now());
            evidence = evidenceRepository.save(evidence);
            ingestedEvidence.add(evidence);

            // Link evidence to active hypothesis
            if (currentHypothesisOpt.isPresent()) {
                HypothesisEvidenceLink link = new HypothesisEvidenceLink();
                link.setHypothesisId(currentHypothesisOpt.get().getId());
                link.setEvidenceId(evidence.getId());
                link.setRelationship("supports");
                linkRepository.save(link);
            }

            signals.add(String.format("[%s] %s (%s)", domain, title, dimension));
        }

        if (response.answer() != null && !response.answer().isBlank()) {
            signals.add(0, "Search Synthesis: " + response.answer().trim());
        }

        return new ExecutionResult(
                "tavily",
                false,
                ingestedSources.size(),
                ingestedClaims.size(),
                ingestedEvidence.size(),
                String.format("Ingested %d genuine external sources from Tavily live search.", ingestedSources.size()),
                signals
        );
    }

    private ExecutionResult executeSimulatedFallback(Project project, String focus) {
        SimulatedMarketResearchProvider.SimulationResult simResult = simulatedProvider.generateSimulation(project, focus);

        var currentHypothesisOpt = hypothesisRepository.findCurrentByProjectId(project.getId());

        Source savedSource = sourceRepository.save(simResult.sources().get(0));

        List<Claim> savedClaims = new ArrayList<>();
        List<Evidence> savedEvidence = new ArrayList<>();

        for (int i = 0; i < simResult.claims().size(); i++) {
            Claim claim = simResult.claims().get(i);
            claim = claimRepository.save(claim);
            savedClaims.add(claim);

            if (i < simResult.evidence().size()) {
                Evidence evidence = simResult.evidence().get(i);
                evidence.setClaimId(claim.getId());
                evidence.setSourceId(savedSource.getId());
                evidence.setEvidenceKind("assumption");
                evidence = evidenceRepository.save(evidence);
                savedEvidence.add(evidence);

                if (currentHypothesisOpt.isPresent() && i == 0) {
                    HypothesisEvidenceLink link = new HypothesisEvidenceLink();
                    link.setHypothesisId(currentHypothesisOpt.get().getId());
                    link.setEvidenceId(evidence.getId());
                    link.setRelationship("supports");
                    linkRepository.save(link);
                }
            }
        }

        return new ExecutionResult(
                "simulated",
                true,
                1,
                savedClaims.size(),
                savedEvidence.size(),
                "Market intelligence and competitor signals generated with synthetic provenance.",
                simResult.signals()
        );
    }

    private static boolean isUsableSourceUrl(String url) {
        if (url == null || url.isBlank()) return false;
        try {
            URI uri = URI.create(url.trim());
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && uri.getHost() != null && !uri.getHost().isBlank() && uri.getUserInfo() == null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    public static String extractPublisherDomain(String url) {
        if (url == null || url.isBlank()) return "web";
        try {
            URI uri = URI.create(url);
            String host = uri.getHost();
            if (host != null) {
                if (host.startsWith("www.")) host = host.substring(4);
                return host.toLowerCase();
            }
        } catch (Exception ignored) {
        }
        // Fallback simple parsing
        String clean = url.replaceFirst("^[a-zA-Z]+://", "");
        int slashIdx = clean.indexOf('/');
        if (slashIdx > 0) clean = clean.substring(0, slashIdx);
        int colonIdx = clean.indexOf(':');
        if (colonIdx > 0) clean = clean.substring(0, colonIdx);
        if (clean.startsWith("www.")) clean = clean.substring(4);
        return clean.isBlank() ? "web" : clean.toLowerCase();
    }

    public static String classifyDimension(String text) {
        if (text == null) return "market";
        String lower = text.toLowerCase();

        if (lower.contains("pricing") || lower.contains("price") || lower.contains("cost") ||
                lower.contains("budget") || lower.contains("spend") || lower.contains("tier") ||
                lower.contains("$") || lower.contains("annual contract") || lower.contains("subscription fee")) {
            return "willingness_to_pay";
        }
        if (lower.contains("problem") || lower.contains("friction") || lower.contains("pain") ||
                lower.contains("struggle") || lower.contains("manual") || lower.contains("delay") ||
                lower.contains("inefficiency") || lower.contains("bottleneck")) {
            return "customer_problem";
        }
        if (lower.contains("demand") || lower.contains("adoption") || lower.contains("traffic") ||
                lower.contains("growth") || lower.contains("volume") || lower.contains("interest") ||
                lower.contains("search volume")) {
            return "demand";
        }
        if (lower.contains("competitor") || lower.contains("alternative") || lower.contains("vs") ||
                lower.contains("incumbent") || lower.contains("differentiation") || lower.contains("moat")) {
            return "differentiation";
        }
        if (lower.contains("channel") || lower.contains("acquisition") || lower.contains("distribution") ||
                lower.contains("outbound") || lower.contains("inbound") || lower.contains("sales pipeline") ||
                lower.contains("viral")) {
            return "acquisition";
        }
        if (lower.contains("margin") || lower.contains("unit economics") || lower.contains("cac") ||
                lower.contains("ltv") || lower.contains("payback") || lower.contains("gross margin")) {
            return "economics";
        }
        return "market";
    }

    private static String researchSubject(Project project) {
        String subject = project.getSubjectDescription();
        if (subject == null || subject.isBlank()) subject = project.getOriginalIdea();
        if (subject == null || subject.isBlank()) subject = project.getName();
        return subject;
    }

    private static String researchFocus(Project project, String requestedFocus) {
        String goal = project.getAnalysisGoal();
        String goalTerms = switch (goal == null ? "VALIDATE_DEMAND" : goal) {
            case "ENTER_NEW_MARKET" -> "target market competitors pricing barriers demand signals";
            case "FIND_GROWTH_OPPORTUNITIES" -> "positioning market gaps adjacent segments competitor weaknesses";
            case "LAUNCH_NEW_PRODUCT" -> "customer problems alternatives demand willingness to pay";
            case "ANALYZE_POSITIONING" -> "positioning target customer alternatives differentiation";
            case "ANALYZE_COMPETITION" -> "competitors alternatives positioning pricing";
            default -> "problem severity ICP alternatives demand signals willingness to pay competitors";
        };
        String geography = project.getGeography() == null || project.getGeography().isBlank() ? "" : " " + project.getGeography().trim();
        String website = project.getWebsite() == null || project.getWebsite().isBlank() ? "" : " website " + project.getWebsite().trim();
        String requested = requestedFocus == null || requestedFocus.isBlank() ? "" : " " + requestedFocus.trim();
        return goalTerms + geography + website + requested;
    }

    private String synthesizeClaimText(String title, String snippet, String dimension, String domain) {
        String cleanTitle = title.replace("\n", " ").trim();
        if (cleanTitle.length() > 140) cleanTitle = cleanTitle.substring(0, 140);
        return String.format("[%s] %s suggests %s dynamics: %s",
                domain, cleanTitle, dimension.replace('_', ' '),
                snippet.length() > 100 ? snippet.substring(0, 100) + "..." : snippet);
    }

    private String synthesizeEvidenceSummary(String snippet, String domain, String publishedDate) {
        String dateSuffix = (publishedDate != null && !publishedDate.isBlank()) ? " (Source Date: " + publishedDate + ")" : "";
        String clean = snippet.replace("\n", " ").trim();
        if (clean.length() > 300) clean = clean.substring(0, 300) + "...";
        return String.format("Retrieved from %s: \"%s\"%s", domain, clean, dateSuffix);
    }
}
