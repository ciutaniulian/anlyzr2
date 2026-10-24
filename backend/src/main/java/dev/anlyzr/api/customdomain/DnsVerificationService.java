package dev.anlyzr.api.customdomain;

import dev.anlyzr.domain.customdomain.CustomDomain;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.naming.Context;
import javax.naming.NamingException;
import javax.naming.directory.Attribute;
import javax.naming.directory.Attributes;
import javax.naming.directory.DirContext;
import javax.naming.directory.InitialDirContext;
import java.time.Instant;
import java.util.Hashtable;

@Service
public class DnsVerificationService {

    private static final Logger log = LoggerFactory.getLogger(DnsVerificationService.class);

    private final String defaultCnameTarget;
    private final String dnsServer;

    public DnsVerificationService(
            @Value("${anlyzr.domains.cname-target}") String defaultCnameTarget,
            @Value("${anlyzr.domains.dns-server:}") String dnsServer
    ) {
        this.defaultCnameTarget = defaultCnameTarget;
        this.dnsServer = dnsServer;
    }

    public boolean verify(CustomDomain domain) {
        String targetHost = domain.getDomain();
        String expectedTarget = domain.getCnameTarget() != null && !domain.getCnameTarget().isBlank()
                ? domain.getCnameTarget()
                : defaultCnameTarget;

        domain.setLastCheckedAt(Instant.now());

        try {
            String resolvedCname = lookupCname(targetHost);
            if (resolvedCname != null) {
                String normalizedResolved = normalizeDnsTarget(resolvedCname);
                String normalizedExpected = normalizeDnsTarget(expectedTarget);

                if (normalizedResolved.equalsIgnoreCase(normalizedExpected)) {
                    if (domain.isVerified()) {
                        // A DNS recheck must not take an already activated HTTPS route offline.
                        domain.setErrorMessage(null);
                    } else {
                        markPendingActivation(domain);
                    }
                    return true;
                } else {
                    domain.setVerificationStatus("failed");
                    domain.setErrorMessage("CNAME points to " + normalizedResolved + " instead of " + normalizedExpected);
                    return false;
                }
            }

            // Fallback: Check TXT record challenge (_anlyzr-challenge.<domain>)
            String challengeHost = "_anlyzr-challenge." + targetHost;
            String txt = lookupTxt(challengeHost);
            if (txt != null && txt.trim().replace("\"", "").equals(domain.getVerificationToken().trim())) {
                markPendingActivation(domain);
                return true;
            }

            domain.setVerificationStatus("failed");
            domain.setErrorMessage("No CNAME record pointing to " + expectedTarget + " or matching TXT challenge found");
            return false;

        } catch (NamingException e) {
            log.debug("DNS lookup failed for host {}: {}", targetHost, e.getMessage());
            domain.setVerificationStatus("failed");
            domain.setErrorMessage("DNS lookup failed: " + e.getMessage());
            return false;
        }
    }

    public String cnameTarget() {
        return defaultCnameTarget;
    }

    private void markPendingActivation(CustomDomain domain) {
        domain.setVerificationStatus("pending_activation");
        domain.setVerifiedAt(null);
        domain.setErrorMessage("DNS ownership confirmed. HTTPS certificate and routing activation are still pending.");
    }

    protected String lookupCname(String host) throws NamingException {
        Hashtable<String, String> env = buildDnsEnv();
        DirContext ctx = createDirContext(env);
        try {
            Attributes attrs = ctx.getAttributes(host, new String[]{"CNAME"});
            if (attrs != null) {
                Attribute attr = attrs.get("CNAME");
                if (attr != null && attr.size() > 0) {
                    return (String) attr.get(0);
                }
            }
            return null;
        } finally {
            ctx.close();
        }
    }

    protected String lookupTxt(String host) throws NamingException {
        Hashtable<String, String> env = buildDnsEnv();
        DirContext ctx = createDirContext(env);
        try {
            Attributes attrs = ctx.getAttributes(host, new String[]{"TXT"});
            if (attrs != null) {
                Attribute attr = attrs.get("TXT");
                if (attr != null && attr.size() > 0) {
                    return (String) attr.get(0);
                }
            }
            return null;
        } finally {
            ctx.close();
        }
    }

    protected DirContext createDirContext(Hashtable<String, String> env) throws NamingException {
        return new InitialDirContext(env);
    }

    private Hashtable<String, String> buildDnsEnv() {
        Hashtable<String, String> env = new Hashtable<>();
        env.put(Context.INITIAL_CONTEXT_FACTORY, "com.sun.jndi.dns.DnsContextFactory");
        if (dnsServer != null && !dnsServer.isBlank()) {
            env.put(Context.PROVIDER_URL, "dns://" + dnsServer);
        }
        env.put("com.sun.jndi.dns.timeout.initial", "3000");
        env.put("com.sun.jndi.dns.timeout.retries", "1");
        return env;
    }

    private String normalizeDnsTarget(String target) {
        if (target == null) return "";
        String trimmed = target.trim();
        if (trimmed.endsWith(".")) {
            return trimmed.substring(0, trimmed.length() - 1);
        }
        return trimmed;
    }
}
