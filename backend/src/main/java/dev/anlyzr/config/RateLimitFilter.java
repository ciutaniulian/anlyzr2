package dev.anlyzr.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Autowired;
import dev.anlyzr.mcp.McpSessionRelay;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.List;
import java.util.Set;

/**
 * Per-IP rate limiter. Auth, public, invitation and expensive start routes use shared database token buckets.
 * MCP continues to use its database window.
 */
@Component
@Order(1)
public class RateLimitFilter extends OncePerRequestFilter {
    private final SharedRateLimiter sharedLimiter;

    public RateLimitFilter(SharedRateLimiter sharedLimiter) {
        this.sharedLimiter = sharedLimiter;
    }

    /** Maximum requests per IP per window. */
    @Value("${anlyzr.public.rate-limit.max-requests:${anlyzr.public.rate-limit.pageview-per-min:60}}")
    private int maxRequests;

    @Value("${anlyzr.public.rate-limit.cta-max-requests:${anlyzr.public.rate-limit.cta-per-min:5}}")
    private int maxCtaRequests;

    @Value("${anlyzr.mcp.rate-limit.max-requests:120}")
    private int maxMcpRequests;

    @Value("${anlyzr.team.rate-limit.invite-max-requests:5}")
    private int maxTeamInviteRequests;

    @Value("${anlyzr.team.rate-limit.accept-max-requests:10}")
    private int maxTeamAcceptRequests;

    @Value("${anlyzr.research.rate-limit.max-requests:${ANLYZR_RESEARCH_RATE_LIMIT_PER_MINUTE:3}}")
    private int maxResearchRequests = 3;

    @Value("${anlyzr.board.rate-limit.max-starts:${ANLYZR_BOARD_RATE_LIMIT_PER_MINUTE:3}}")
    private int maxBoardStartRequests = 3;

    @Value("${anlyzr.auth.rate-limit.max-requests:${ANLYZR_AUTH_RATE_LIMIT_PER_MINUTE:10}}")
    private int maxAuthRequests = 10;

    @Value("${anlyzr.client-errors.rate-limit.max-requests:10}")
    private int maxClientErrorRequests = 10;

    private volatile List<ProxyRange> trustedProxies = List.of();

    @Value("${anlyzr.public.rate-limit.trusted-proxies:${ANLYZR_TRUSTED_PROXY_IPS:}}")
    void configureTrustedProxies(String configuredRanges) {
        List<ProxyRange> ranges = new ArrayList<>();
        if (configuredRanges != null) {
            for (String entry : configuredRanges.split(",", -1)) {
                ProxyRange range = ProxyRange.parse(entry.trim());
                if (range != null) ranges.add(range);
            }
        }
        trustedProxies = List.copyOf(ranges);
    }

    /** Window size in milliseconds (1 minute). */
    private static final long WINDOW_MS = 60_000L;

    @Autowired(required = false)
    private McpSessionRelay mcpRelay;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !path.startsWith("/api/public/") && !path.startsWith("/api/auth/")
                && !path.startsWith("/api/mcp/") && !isTeamInvitationRequest(request)
                && !isResearchRequest(request) && !isBoardStartRequest(request)
                && !isClientErrorRequest(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String ip = resolveClientIp(request);
        long now = System.currentTimeMillis();

        if (request.getRequestURI().startsWith("/api/mcp/")) {
            long[] mcpWindow;
            if (mcpRelay != null) {
                McpSessionRelay.RateWindow shared = mcpRelay.incrementRate(ip);
                mcpWindow = new long[] {shared.startedAtMillis(), shared.count()};
            } else {
                // A missing relay is a configuration error, never a process-local bypass.
                response.sendError(503, "Rate limiter unavailable");
                return;
            }
            if (mcpWindow[1] > maxMcpRequests) {
                reject(response, Math.max(1, (WINDOW_MS - (now - mcpWindow[0]) + 999) / 1000));
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if (isTeamInvitationRequest(request)) {
            boolean accepting = "/api/team/invitations/accept".equals(request.getRequestURI());
            SharedRateLimiter.Decision team = sharedLimiter.consume((accepting ? "team-accept:" : "team-invite:") + ip,
                    accepting ? maxTeamAcceptRequests : maxTeamInviteRequests);
            if (!team.allowed()) {
                reject(response, team.retryAfterSeconds());
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if (isResearchRequest(request) || isBoardStartRequest(request)) {
            boolean research = isResearchRequest(request);
            SharedRateLimiter.Decision expensive = sharedLimiter.consume(
                    (research ? "research:" : "board-start:") + ip,
                    research ? maxResearchRequests : maxBoardStartRequests);
            if (!expensive.allowed()) {
                reject(response, expensive.retryAfterSeconds());
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if (isAuthRequest(request)) {
            SharedRateLimiter.Decision auth = sharedLimiter.consume("auth:" + ip, maxAuthRequests);
            if (!auth.allowed()) {
                reject(response, auth.retryAfterSeconds());
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if (isClientErrorRequest(request)) {
            SharedRateLimiter.Decision clientError = sharedLimiter.consume("client-error:" + ip, maxClientErrorRequests);
            if (!clientError.allowed()) {
                reject(response, clientError.retryAfterSeconds());
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        SharedRateLimiter.Decision general = sharedLimiter.consume("general:" + ip, maxRequests);
        if (!general.allowed()) {
            reject(response, general.retryAfterSeconds());
            return;
        }

        if (isCtaConversion(request)) {
            SharedRateLimiter.Decision cta = sharedLimiter.consume("cta:" + ip, maxCtaRequests);
            if (!cta.allowed()) {
                reject(response, cta.retryAfterSeconds());
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isCtaConversion(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return false;
        String path = request.getRequestURI();
        return path.matches("^/api/public/v/[^/]+/conversion$")
                || Set.of("/api/public/custom-domain/conversion", "/api/public/custom-domain/cta", "/api/public/cta").contains(path);
    }

    private boolean isTeamInvitationRequest(HttpServletRequest request) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && Set.of("/api/team/invitations", "/api/team/invitations/accept")
                        .contains(request.getRequestURI());
    }

    private boolean isAuthRequest(HttpServletRequest request) {
        return Set.of(
                "/api/auth/login",
                "/api/auth/register",
                "/api/auth/forgot-password",
                "/api/auth/reset-password",
                "/api/auth/refresh",
                "/api/auth/oauth"
        ).contains(request.getRequestURI());
    }

    private boolean isResearchRequest(HttpServletRequest request) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && request.getRequestURI().matches("^/api/projects/[^/]+/(research|prospects/discover|prospects/[^/]+/draft-message|reply-synthesis)$");
    }

    private boolean isBoardStartRequest(HttpServletRequest request) {
        if (!"POST".equalsIgnoreCase(request.getMethod())) return false;
        String path = request.getRequestURI();
        return path.matches("^/api/projects/[^/]+/(validation-board-runs|autonomous/start)$");
    }

    private boolean isClientErrorRequest(HttpServletRequest request) {
        return "POST".equalsIgnoreCase(request.getMethod())
                && "/api/client-errors".equals(request.getRequestURI());
    }

    private void reject(HttpServletResponse response, long retryAfterSeconds) throws IOException {
        response.setStatus(429);
        response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
        response.setContentType("application/json");
        response.getWriter().write("""
                {"error":"Too Many Requests","message":"Rate limit exceeded. Please slow down."}
                """.strip());
    }

    private String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = request.getRemoteAddr();
        InetAddress peer = parseIp(remoteAddr);
        if (peer == null) return remoteAddr;
        String canonicalPeer = peer.getHostAddress();
        if (!isTrusted(peer)) return canonicalPeer;

        // Only configured reverse proxies may supply the originating client IP.
        List<String> hops = new ArrayList<>();
        Enumeration<String> headerValues = request.getHeaders("X-Forwarded-For");
        if (headerValues != null) {
            while (headerValues.hasMoreElements()) {
                String headerValue = headerValues.nextElement();
                if (headerValue != null) {
                    for (String hop : headerValue.split(",", -1)) {
                        hops.add(hop.trim());
                    }
                }
            }
        }
        if (!hops.isEmpty()) {
            for (int i = hops.size() - 1; i >= 0; i--) {
                String hop = hops.get(i);
                InetAddress address = parseIp(hop);
                // An invalid or blank hop cannot be used as a bucket key or skipped toward a spoofed value.
                if (address == null) return canonicalPeer;
                if (!isTrusted(address)) return address.getHostAddress();
            }
        }
        return canonicalPeer;
    }

    private boolean isTrusted(InetAddress address) {
        for (ProxyRange range : trustedProxies) {
            if (range.contains(address)) return true;
        }
        return false;
    }

    private static InetAddress parseIp(String value) {
        if (value == null || value.isEmpty()) return null;
        if (value.indexOf(':') >= 0) {
            if (!value.matches("[0-9a-fA-F:]+")) return null;
            try {
                InetAddress address = InetAddress.getByName(value);
                return address instanceof Inet6Address ? address : null;
            } catch (UnknownHostException ignored) {
                return null;
            }
        }

        String[] octets = value.split("\\.", -1);
        if (octets.length != 4) return null;
        byte[] bytes = new byte[4];
        for (int i = 0; i < octets.length; i++) {
            String octet = octets[i];
            if (octet.isEmpty() || octet.length() > 3 || (octet.length() > 1 && octet.charAt(0) == '0')) return null;
            int number = 0;
            for (int j = 0; j < octet.length(); j++) {
                char digit = octet.charAt(j);
                if (digit < '0' || digit > '9') return null;
                number = number * 10 + digit - '0';
            }
            if (number > 255) return null;
            bytes[i] = (byte) number;
        }
        try {
            return InetAddress.getByAddress(bytes);
        } catch (UnknownHostException impossible) {
            return null;
        }
    }

    private record ProxyRange(byte[] network, int prefixBits) {
        static ProxyRange parse(String entry) {
            if (entry.isEmpty()) return null;
            int slash = entry.indexOf('/');
            InetAddress address = parseIp(slash < 0 ? entry : entry.substring(0, slash));
            if (address == null) return null;
            int prefix = address.getAddress().length * 8;
            if (slash >= 0) {
                String bits = entry.substring(slash + 1);
                if (bits.isEmpty() || !bits.matches("[0-9]{1,3}")) return null;
                prefix = Integer.parseInt(bits);
                // A zero-bit range would trust every peer of this address family.
                if (prefix == 0 || prefix > address.getAddress().length * 8) return null;
            }
            return new ProxyRange(address.getAddress(), prefix);
        }

        boolean contains(InetAddress address) {
            byte[] candidate = address.getAddress();
            if (candidate.length != network.length) return false;
            int wholeBytes = prefixBits / 8;
            for (int i = 0; i < wholeBytes; i++) {
                if (candidate[i] != network[i]) return false;
            }
            int remainder = prefixBits % 8;
            if (remainder == 0) return true;
            int mask = 0xff << (8 - remainder);
            return (candidate[wholeBytes] & mask) == (network[wholeBytes] & mask);
        }
    }
}
