package dev.anlyzr.api.customdomain;

import dev.anlyzr.api.customdomain.CustomDomainDtos.*;
import dev.anlyzr.api.audit.OperationalAuditService;
import dev.anlyzr.api.project.ProjectDtos.LandingPageDto;
import dev.anlyzr.api.project.ProjectDtos.PublicValidationPageDto;
import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.api.publicval.PublicCtaEmail;
import dev.anlyzr.common.IdGenerator;
import dev.anlyzr.domain.customdomain.CustomDomain;
import dev.anlyzr.domain.customdomain.CustomDomainRepository;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.landingpage.PublicCtaSubmission;
import dev.anlyzr.domain.landingpage.PublicCtaSubmissionRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import dev.anlyzr.api.team.TeamAccessService;
import dev.anlyzr.api.team.TeamPermission;

import java.time.Instant;
import java.net.URI;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class CustomDomainService {

    private static final Logger log = LoggerFactory.getLogger(CustomDomainService.class);

    private static final Pattern DOMAIN_PATTERN = Pattern.compile(
            "^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z0-9][a-zA-Z0-9-]{0,61}[a-zA-Z0-9]$"
    );

    private static final Set<String> SYSTEM_HOSTS = Set.of(
            "localhost",
            "127.0.0.1",
            "0.0.0.0",
            "::1",
            "anlyzr.dev",
            "api.anlyzr.dev",
            "domains.anlyzr.dev",
            "example.com"
    );

    private final CustomDomainRepository customDomainRepository;
    private final ProjectRepository projectRepository;
    private final LandingPageRepository landingPageRepository;
    private final PublicCtaSubmissionRepository ctaSubmissionRepository;
    private final SourceRepository sourceRepository;
    private final ClaimRepository claimRepository;
    private final EvidenceRepository evidenceRepository;
    private final ProjectService projectService;
    private final DnsVerificationService dnsVerificationService;
    private final Environment environment;
    private final OperationalAuditService audit;
    private final TeamAccessService teamAccess;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private org.springframework.transaction.support.TransactionTemplate transactions;

    @org.springframework.beans.factory.annotation.Autowired
    public CustomDomainService(
            CustomDomainRepository customDomainRepository,
            ProjectRepository projectRepository,
            LandingPageRepository landingPageRepository,
            PublicCtaSubmissionRepository ctaSubmissionRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            ProjectService projectService,
            DnsVerificationService dnsVerificationService,
            Environment environment,
            OperationalAuditService audit,
            @org.springframework.beans.factory.annotation.Autowired(required = false) TeamAccessService teamAccess
    ) {
        this.customDomainRepository = customDomainRepository;
        this.projectRepository = projectRepository;
        this.landingPageRepository = landingPageRepository;
        this.ctaSubmissionRepository = ctaSubmissionRepository;
        this.sourceRepository = sourceRepository;
        this.claimRepository = claimRepository;
        this.evidenceRepository = evidenceRepository;
        this.projectService = projectService;
        this.dnsVerificationService = dnsVerificationService;
        this.environment = environment;
        this.audit = audit;
        this.teamAccess = teamAccess;
    }

    public CustomDomainService(
            CustomDomainRepository customDomainRepository,
            ProjectRepository projectRepository,
            LandingPageRepository landingPageRepository,
            PublicCtaSubmissionRepository ctaSubmissionRepository,
            SourceRepository sourceRepository,
            ClaimRepository claimRepository,
            EvidenceRepository evidenceRepository,
            ProjectService projectService,
            DnsVerificationService dnsVerificationService,
            Environment environment,
            OperationalAuditService audit
    ) {
        this(customDomainRepository, projectRepository, landingPageRepository, ctaSubmissionRepository,
                sourceRepository, claimRepository, evidenceRepository, projectService, dnsVerificationService,
                environment, audit, null);
    }

    // Retain the direct-construction seam used by isolated domain guard tests.
    public CustomDomainService(CustomDomainRepository customDomainRepository, ProjectRepository projectRepository,
            LandingPageRepository landingPageRepository, PublicCtaSubmissionRepository ctaSubmissionRepository,
            SourceRepository sourceRepository, ClaimRepository claimRepository, EvidenceRepository evidenceRepository,
            ProjectService projectService, DnsVerificationService dnsVerificationService, Environment environment) {
        this(customDomainRepository, projectRepository, landingPageRepository, ctaSubmissionRepository,
                sourceRepository, claimRepository, evidenceRepository, projectService, dnsVerificationService,
                environment, null, null);
    }

    public String normalizeDomain(String rawDomain) {
        if (rawDomain == null || rawDomain.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Domain name is required");
        }
        String domain = rawDomain.trim().toLowerCase(Locale.ROOT);
        domain = domain.replaceFirst("^[a-zA-Z]+://", "");
        if (domain.contains("/")) {
            domain = domain.substring(0, domain.indexOf('/'));
        }
        if (domain.contains(":")) {
            domain = domain.substring(0, domain.indexOf(':'));
        }
        domain = domain.trim();

        if (domain.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Domain name cannot be empty");
        }

        if (isSystemHost(domain)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "System domain '" + domain + "' cannot be registered as custom domain");
        }

        if (!DOMAIN_PATTERN.matcher(domain).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid domain format: " + domain);
        }

        return domain;
    }

    public boolean isSystemHost(String host) {
        if (host == null) return true;
        String clean = normalizeHostHeader(host);
        String appBaseUrl = environment.getProperty("APP_BASE_URL", "");
        String appHost = "";
        if (!appBaseUrl.isBlank()) {
            try {
                appHost = Optional.ofNullable(URI.create(appBaseUrl).getHost()).orElse("").toLowerCase(Locale.ROOT);
            } catch (IllegalArgumentException ignored) {
                // Invalid deployment configuration must not make an arbitrary Host trusted.
            }
        }
        return SYSTEM_HOSTS.contains(clean)
                || (!appHost.isBlank() && appHost.equals(clean))
                || clean.endsWith(".anlyzr.dev")
                || clean.endsWith(".vercel.app")
                || clean.endsWith(".trycloudflare.com");
    }

    public String normalizeHostHeader(String hostHeader) {
        if (hostHeader == null) return "";
        String host = hostHeader.trim().toLowerCase(Locale.ROOT);
        if (host.startsWith("[")) {
            int closeBracket = host.indexOf(']');
            if (closeBracket > 1 && (closeBracket == host.length() - 1 || host.charAt(closeBracket + 1) == ':')) {
                return host.substring(1, closeBracket);
            }
            return host;
        }
        int colon = host.indexOf(':');
        if (colon != -1 && colon == host.lastIndexOf(':')) {
            return host.substring(0, colon);
        }
        return host;
    }

    private boolean isDomainsEnabled() {
        if (environment == null) return true;
        return environment.getProperty("anlyzr.domains.enabled", Boolean.class, true);
    }

    @Transactional
    public CustomDomainDto createDomain(String userId, String projectId, CreateCustomDomainRequest req) {
        if (!isDomainsEnabled()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Custom domains are disabled in this environment.");
        }
        verifyProjectWriteAccess(userId, projectId);
        String domain = normalizeDomain(req.domain());

        if (customDomainRepository.existsByDomain(domain)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Domain '" + domain + "' is already connected to an Anlyzr project");
        }

        String landingPageId = req.landingPageId();
        if (landingPageId != null && !landingPageId.isBlank()) {
            landingPageRepository.findByIdAndProjectId(landingPageId, projectId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Landing page not found in this project"));
        } else {
            List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(projectId);
            if (!pages.isEmpty()) {
                landingPageId = pages.get(0).getId();
            }
        }

        CustomDomain customDomain = new CustomDomain(projectId, landingPageId, domain);
        customDomain.setVerificationToken("token_" + IdGenerator.newId());
        customDomain.setCnameTarget(dnsVerificationService.cnameTarget());
        customDomain.setVerificationStatus("pending");

        CustomDomain saved;
        try {
            saved = customDomainRepository.saveAndFlush(customDomain);
        } catch (DataIntegrityViolationException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Domain '" + domain + "' is already connected to an Anlyzr project");
        }
        recordAudit(userId, projectId, "CUSTOM_DOMAIN_CREATED", saved.getId());
        return toDto(saved, false);
    }

    @Transactional(readOnly = true)
    public List<CustomDomainDto> listDomains(String userId, String projectId) {
        verifyProjectReadAccess(userId, projectId);
        return customDomainRepository.findByProjectIdOrderByCreatedAtDesc(projectId)
                .stream()
                .map(d -> toDto(d, "simulated".equalsIgnoreCase(d.getVerificationStatus())))
                .toList();
    }

    @Transactional(readOnly = true)
    public CustomDomainDto getDomain(String userId, String projectId, String domainId) {
        verifyProjectReadAccess(userId, projectId);
        CustomDomain domain = customDomainRepository.findByIdAndProjectId(domainId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom domain not found"));
        return toDto(domain, "simulated".equalsIgnoreCase(domain.getVerificationStatus()));
    }

    @Transactional
    public void deleteDomain(String userId, String projectId, String domainId) {
        verifyProjectWriteAccess(userId, projectId);
        CustomDomain domain = customDomainRepository.findByIdAndProjectId(domainId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom domain not found"));
        if (domain.isVerified() || "provisioning".equalsIgnoreCase(domain.getVerificationStatus())
                || domain.getActivationCertificateArn() != null || domain.getActivationListenerRuleArn() != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Deactivate the HTTPS certificate and listener route before disconnecting this live domain");
        }
        customDomainRepository.delete(domain);
        recordAudit(userId, projectId, "CUSTOM_DOMAIN_DISCONNECTED", domain.getId());
    }

    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    public VerifyDomainResponse verifyDomain(String userId, String projectId, String domainId) {
        if (!isDomainsEnabled()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Custom domains are disabled in this environment.");
        }
        verifyProjectWriteAccess(userId, projectId);
        CustomDomain domain = customDomainRepository.findByIdAndProjectId(domainId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom domain not found"));

        if ("provisioning".equalsIgnoreCase(domain.getVerificationStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "HTTPS activation is in progress");
        }

        boolean verified = dnsVerificationService.verify(domain);
        if (transactions != null) {
            transactions.executeWithoutResult(status -> {
                customDomainRepository.save(domain);
                recordAudit(userId, projectId, verified ? "CUSTOM_DOMAIN_DNS_CONFIRMED" : "CUSTOM_DOMAIN_DNS_CHECKED", domain.getId());
            });
        } else {
            customDomainRepository.save(domain);
            recordAudit(userId, projectId, verified ? "CUSTOM_DOMAIN_DNS_CONFIRMED" : "CUSTOM_DOMAIN_DNS_CHECKED", domain.getId());
        }

        return new VerifyDomainResponse(
                domain.getId(),
                domain.getDomain(),
                domain.getVerificationStatus(),
                domain.getVerifiedAt() != null ? domain.getVerifiedAt().toString() : null,
                false,
                verified && domain.isVerified() ? "Domain DNS and HTTPS activation remain verified."
                        : verified ? "DNS ownership confirmed. HTTPS certificate and routing activation are still pending."
                        : domain.getErrorMessage(),
                domain.getErrorMessage()
        );
    }

    @Transactional
    public VerifyDomainResponse simulateVerifyDomain(String userId, String projectId, String domainId) {
        if (!simulationEnabled()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Simulation is unavailable");
        }
        verifyProjectWriteAccess(userId, projectId);
        CustomDomain domain = customDomainRepository.findByIdAndProjectId(domainId, projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Custom domain not found"));

        domain.setVerificationStatus("simulated");
        Instant now = Instant.now();
        domain.setVerifiedAt(now);
        domain.setLastCheckedAt(now);
        domain.setErrorMessage(null);
        customDomainRepository.save(domain);
        recordAudit(userId, projectId, "CUSTOM_DOMAIN_SIMULATED", domain.getId());

        return new VerifyDomainResponse(
                domain.getId(),
                domain.getDomain(),
                "simulated",
                now.toString(),
                true,
                "Domain simulated and verified in development mode.",
                null
        );
    }

    @Transactional(readOnly = true)
    public PublicValidationPageDto resolveLandingPageByHost(String hostHeader) {
        String host = normalizeHostHeader(hostHeader);
        CustomDomain customDomain = findRoutableDomain(host)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Domain '" + host + "' is not connected to an active Anlyzr landing page"
                ));

        LandingPage page = resolvePageForDomain(customDomain);
        if (page == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No active landing page found for custom domain " + host);
        }

        LandingPage finalPage = page;
        Project project = projectRepository.findById(customDomain.getProjectId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found for custom domain"));

        return new PublicValidationPageDto(
                toLandingPageDto(finalPage),
                project.getName(),
                project.getTargetCustomer(),
                project.getBusinessCategory(),
                project.isSynthetic()
        );
    }

    @Transactional
    public void recordPageView(String hostHeader) {
        String host = normalizeHostHeader(hostHeader);
        CustomDomain customDomain = findRoutableDomain(host)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Domain not found"));

        LandingPage page = resolvePageForDomainForUpdate(customDomain);
        if (page == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No active landing page found");
        page.setVisitorCount(page.getVisitorCount() + 1);
        landingPageRepository.save(page);
        projectService.syncLandingPageOutcomeToExperiments(page);
    }

    @Transactional
    public void recordConversion(String hostHeader, CustomDomainConversionReq req) {
        final String host;
        if (hostHeader != null && !normalizeHostHeader(hostHeader).isBlank()) {
            host = normalizeHostHeader(hostHeader);
        } else if (req.domain() != null && !req.domain().isBlank()) {
            host = normalizeHostHeader(req.domain());
        } else {
            host = "";
        }

        CustomDomain customDomain = findRoutableDomain(host)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Domain '" + host + "' not found or unverified"));

        LandingPage page = resolvePageForDomainForUpdate(customDomain);
        if (page == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No landing page found for domain " + host);
        }

        String email = PublicCtaEmail.normalize(req.email());

        page.setCtaClickCount(page.getCtaClickCount() + 1);
        if (email != null) {
            page.setSignupCount(page.getSignupCount() + 1);
        }
        landingPageRepository.save(page);
        projectService.syncLandingPageOutcomeToExperiments(page);

        // Record PublicCtaSubmission with custom domain attribution
        PublicCtaSubmission sub = new PublicCtaSubmission();
        sub.setPageId(page.getId());
        sub.setEmail(email);
        sub.setName(req.name());
        sub.setAction(req.action());
        sub.setNotes(req.notes());
        sub.setCustomDomain(host);
        ctaSubmissionRepository.save(sub);

        projectRepository.findByIdForUpdate(customDomain.getProjectId())
                .or(() -> projectRepository.findById(customDomain.getProjectId()))
                .ifPresent(project -> {
            projectService.addTimelineEvent(
                    project.getId(),
                    "Custom domain conversion",
                    "Visitor converted on " + host + "; contact details are stored separately.",
                    "experiment"
            );

            if (email != null) {
                String sourceUrl = "https://" + host;
                Source existingSrc = sourceRepository.findByProjectIdAndUrl(project.getId(), sourceUrl).orElse(null);
                String srcId;
                if (existingSrc != null && existingSrc.getId() != null) {
                    srcId = existingSrc.getId();
                } else {
                    Source newSrc = new Source();
                    newSrc.setId(IdGenerator.newId());
                    newSrc.setProjectId(project.getId());
                    newSrc.setTitle("Custom Domain Conversion: " + (page.getHeadline() != null ? page.getHeadline() : host));
                    newSrc.setType("analytics_event");
                    newSrc.setPublisher("Custom Domain (" + host + ")");
                    newSrc.setUrl(sourceUrl);
                    newSrc.setStatus("user_supplied");
                    newSrc.setNote("Unverified public form submission via '" + req.action() + "' on custom domain " + host + "; contact details are stored separately.");
                    newSrc.setCapturedAt(Instant.now());
                    Source savedSrc = sourceRepository.save(newSrc);
                    srcId = savedSrc != null && savedSrc.getId() != null ? savedSrc.getId() : newSrc.getId();
                }

                Claim cl = new Claim();
                cl.setId(IdGenerator.newId());
                cl.setProjectId(project.getId());
                cl.setText("Unverified visitor submitted a public form on " + host + " (" + req.action() + ")");
                cl.setAssumptionType("demand");
                cl.setConfidence(0);
                cl.setStatus("user_supplied");
                Claim savedCl = claimRepository.save(cl);

                Evidence ev = new Evidence();
                ev.setId(IdGenerator.newId());
                ev.setProjectId(project.getId());
                ev.setClaimId(savedCl.getId());
                ev.setSourceId(srcId);
                ev.setDimension("demand");
                ev.setStatus("user_supplied");
                ev.setEvidenceKind("assumption");
                ev.setStrength("weak");
                ev.setSummary("Unverified public form submission on custom domain " + host + " for '" + page.getCta() + "'");
                ev.setCapturedAt(Instant.now());
                evidenceRepository.save(ev);
            }

            projectService.evaluateAndApplyVerdict(project);
            projectRepository.save(project);
        });
    }

    private LandingPage resolvePageForDomainForUpdate(CustomDomain domain) {
        LandingPage resolved = resolvePageForDomain(domain);
        if (resolved == null || resolved.getId() == null) {
            return resolved;
        }
        return landingPageRepository.findByIdForUpdate(resolved.getId())
                .filter(CustomDomainService::isPubliclyPublished)
                .orElse(resolved);
    }

    private LandingPage resolvePageForDomain(CustomDomain domain) {
        if (domain.getLandingPageId() != null) {
            Optional<LandingPage> p = landingPageRepository.findById(domain.getLandingPageId());
            return p.filter(page -> domain.getProjectId().equals(page.getProjectId()) && isPubliclyPublished(page)).orElse(null);
        }
        List<LandingPage> pages = landingPageRepository.findByProjectIdOrderByCreatedAtDesc(domain.getProjectId());
        return pages.stream().filter(CustomDomainService::isPubliclyPublished).findFirst().orElse(null);
    }

    private static boolean isPubliclyPublished(LandingPage page) {
        return "published".equals(page.getState()) || "published_mock".equals(page.getState());
    }

    private Project verifyProjectReadAccess(String userId, String projectId) {
        if (teamAccess != null) {
            return teamAccess.requireProject(userId, projectId, TeamPermission.PROJECT_READ);
        }
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    private Project verifyProjectWriteAccess(String userId, String projectId) {
        if (teamAccess != null) {
            return teamAccess.requireProject(userId, projectId, TeamPermission.PROJECT_WRITE);
        }
        return projectRepository.findByIdAndUserId(projectId, userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found or access denied"));
    }

    /** A simulated row may serve demo traffic only under explicit development/test profiles. */
    public Optional<CustomDomain> findRoutableDomain(String host) {
        Optional<CustomDomain> verified = customDomainRepository.findByDomainAndVerificationStatus(host, "verified");
        Optional<CustomDomain> activated = verified.filter(CustomDomain::isVerified);
        return activated.isPresent() || !simulationEnabled()
                ? activated
                : customDomainRepository.findByDomainAndVerificationStatus(host, "simulated");
    }

    private boolean simulationEnabled() {
        String[] profiles = environment.getActiveProfiles();
        return profiles.length > 0 && Arrays.stream(profiles)
                .allMatch(profile -> "dev".equals(profile) || "test".equals(profile));
    }

    private CustomDomainDto toDto(CustomDomain d, boolean simulated) {
        return new CustomDomainDto(
                d.getId(),
                d.getProjectId(),
                d.getLandingPageId(),
                d.getDomain(),
                d.getVerificationStatus(),
                d.getVerificationToken(),
                d.getCnameTarget(),
                d.getCreatedAt() != null ? d.getCreatedAt().toString() : null,
                d.getVerifiedAt() != null ? d.getVerifiedAt().toString() : null,
                d.getLastCheckedAt() != null ? d.getLastCheckedAt().toString() : null,
                d.getErrorMessage(),
                simulated
        );
    }

    private void recordAudit(String userId, String projectId, String action, String domainId) {
        if (audit != null) audit.record(userId, projectId, action, "CUSTOM_DOMAIN", domainId, "SUCCEEDED");
    }

    private LandingPageDto toLandingPageDto(LandingPage lp) {
        List<String> bullets = Collections.emptyList();
        try {
            if (lp.getValuePropBullets() != null) {
                bullets = new ArrayList<>(lp.getValuePropBullets());
            }
        } catch (Exception ignored) {
            bullets = Collections.emptyList();
        }

        List<String> trusts = Collections.emptyList();
        try {
            if (lp.getTrustElements() != null) {
                trusts = new ArrayList<>(lp.getTrustElements());
            }
        } catch (Exception ignored) {
            trusts = Collections.emptyList();
        }

        return new LandingPageDto(
                lp.getId(),
                lp.getProjectId(),
                lp.getSlug(),
                lp.getHypothesisId(),
                lp.getHypothesis(),
                lp.getAudience(),
                lp.getHeadline(),
                lp.getSubheadline(),
                lp.getValueProposition(),
                bullets,
                lp.getCta(),
                trusts,
                lp.getTrustDisclaimerText(),
                lp.getPricingSignal(),
                lp.getSuccessCriteria(),
                lp.getState(),
                lp.getVisitorCount(),
                lp.getCtaClickCount(),
                lp.getSignupCount(),
                lp.getPublishedAt() != null ? lp.getPublishedAt().toString() : null
        );
    }
}
