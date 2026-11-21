package dev.anlyzr.config;

import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import dev.anlyzr.mcp.McpSessionRelay;

import java.util.concurrent.atomic.AtomicInteger;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import static org.assertj.core.api.Assertions.assertThat;

class RateLimitFilterTest {
    @Test
    void authenticationUsesDedicatedAuthBudgetIndependentOfPublicValidation() throws Exception {
        RateLimitFilter filter = filter(2, 5, "");
        ReflectionTestUtils.setField(filter, "maxAuthRequests", 2);
        AtomicInteger passed = new AtomicInteger();
        String ip = "198.51.100.77";
        assertThat(invoke(filter, "/api/auth/login", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/auth/register", ip, null, passed).getStatus()).isEqualTo(200);
        MockHttpServletResponse authDenied = invoke(filter, "/api/auth/forgot-password", ip, null, passed);
        assertThat(authDenied.getStatus()).isEqualTo(429);
        assertThat(authDenied.getHeader("Retry-After")).isNotBlank();
        // Public general budget remains independent of auth budget
        assertThat(invoke(filter, "/api/public/v/test", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", ip, null, passed).getStatus()).isEqualTo(429);
        assertThat(passed.get()).isEqualTo(4);
    }

    @Test
    void clientCannotRotateForwardedHeaderToBypassLimit() throws Exception {
        RateLimitFilter filter = filter(2, 5, "");
        AtomicInteger passed = new AtomicInteger();
        for (int i = 0; i < 3; i++) {
            MockHttpServletResponse response = invoke(filter, "/api/public/v/test", "198.51.100.17",
                    "203.0.113." + (i + 1), passed);
            assertThat(response.getStatus()).isEqualTo(i < 2 ? 200 : 429);
        }
        assertThat(passed.get()).isEqualTo(2);
    }

    @Test
    void configuredProxyMayForwardDistinctClientAddresses() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.0.0.17");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "10.0.0.17", "203.0.113.41", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.0.0.17", "203.0.113.42", passed).getStatus()).isEqualTo(200);
        assertThat(passed.get()).isEqualTo(2);
    }

    @Test
    void trustedProxyUsesNearestUntrustedHopInsteadOfSpoofedLeftmostValue() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.0.0.18");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "10.0.0.18", "203.0.113.1, 198.51.100.19", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.0.0.18", "203.0.113.2, 198.51.100.19", passed).getStatus()).isEqualTo(429);
        assertThat(passed.get()).isEqualTo(1);
    }

    @Test
    void privateProxyCidrsPreserveTheNearestPublicClientAcrossSeveralHops() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.42.0.0/24,172.20.1.0/24,192.168.2.0/24");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "10.42.0.17",
                "203.0.113.1, 198.51.100.119, 172.20.1.4, 192.168.2.5", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.42.0.17",
                "203.0.113.2, 198.51.100.119, 172.20.1.4, 192.168.2.5", passed).getStatus()).isEqualTo(429);
        assertThat(invoke(filter, "/api/public/v/test", "10.42.0.17",
                "203.0.113.2, 198.51.100.120, 172.20.1.4, 192.168.2.5", passed).getStatus()).isEqualTo(200);
        assertThat(passed.get()).isEqualTo(2);
    }

    @Test
    void cidrDoesNotTrustAnOutOfRangePeer() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.42.0.0/24");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "10.42.1.17", "198.51.100.1", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.42.1.17", "198.51.100.2", passed).getStatus()).isEqualTo(429);
    }

    @Test
    void malformedTrustedRangesAndForwardedHopsFailClosed() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.45.0.0/999,10.43.0.0/0,localhost,10.44.0.0/24");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "10.45.0.17", "198.51.100.1", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.45.0.17", "198.51.100.2", passed).getStatus()).isEqualTo(429);

        assertThat(invoke(filter, "/api/public/v/test", "10.44.0.17",
                "203.0.113.1, invalid.example", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "10.44.0.17",
                "203.0.113.2, invalid.example", passed).getStatus()).isEqualTo(429);
    }

    @Test
    void ipv6CidrTrustUsesRightmostUntrustedHop() throws Exception {
        RateLimitFilter filter = filter(1, 5, "fd00::/8");
        AtomicInteger passed = new AtomicInteger();
        assertThat(invoke(filter, "/api/public/v/test", "fd12::17",
                "2001:db8::1, 2001:db8::19, fd34::5", passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/public/v/test", "fd12::17",
                "2001:db8::2, 2001:db8::19, fd34::5", passed).getStatus()).isEqualTo(429);
    }

    @Test
    void ctaConversionHasFivePerMinuteCapAcrossPublicEndpoints() throws Exception {
        RateLimitFilter filter = filter(60, 5, "");
        AtomicInteger passed = new AtomicInteger();
        String[] paths = {
                "/api/public/v/test/conversion",
                "/api/public/custom-domain/conversion",
                "/api/public/custom-domain/cta",
                "/api/public/cta",
                "/api/public/v/another/conversion",
                "/api/public/v/test/conversion"
        };
        for (int i = 0; i < paths.length; i++) {
            MockHttpServletResponse response = invoke(filter, paths[i], "198.51.100.18", null, passed);
            assertThat(response.getStatus()).isEqualTo(i < 5 ? 200 : 429);
        }
        assertThat(passed.get()).isEqualTo(5);
    }

    @Test
    void mcpSseAndMessagesShareASeparatePerIpLimit() throws Exception {
        RateLimitFilter filter = filter(1, 5, "");
        ReflectionTestUtils.setField(filter, "maxMcpRequests", 2);
        McpSessionRelay relay = mock(McpSessionRelay.class);
        long start = System.currentTimeMillis();
        when(relay.incrementRate("192.0.2.243"))
                .thenReturn(new McpSessionRelay.RateWindow(start, 1),
                        new McpSessionRelay.RateWindow(start, 2),
                        new McpSessionRelay.RateWindow(start, 3));
        ReflectionTestUtils.setField(filter, "mcpRelay", relay);
        AtomicInteger passed = new AtomicInteger();
        String ip = "192.0.2.243";
        assertThat(invoke(filter, "/api/mcp/sse", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/mcp/messages", ip, null, passed).getStatus()).isEqualTo(200);
        MockHttpServletResponse denied = invoke(filter, "/api/mcp/messages", ip, "203.0.113.77", passed);
        assertThat(denied.getStatus()).isEqualTo(429);
        assertThat(denied.getHeader("Retry-After")).isNotBlank();
        assertThat(passed.get()).isEqualTo(2);
    }

    @Test
    void teamInvitationAndAcceptanceHaveSeparatePerIpCaps() throws Exception {
        RateLimitFilter filter = filter(60, 5, "");
        ReflectionTestUtils.setField(filter, "maxTeamInviteRequests", 1);
        ReflectionTestUtils.setField(filter, "maxTeamAcceptRequests", 2);
        AtomicInteger passed = new AtomicInteger();
        String ip = "192.0.2.244";
        assertThat(invoke(filter, "/api/team/invitations", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/team/invitations", ip, null, passed).getStatus()).isEqualTo(429);
        assertThat(invoke(filter, "/api/team/invitations/accept", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/team/invitations/accept", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/team/invitations/accept", ip, null, passed).getStatus()).isEqualTo(429);
        assertThat(passed.get()).isEqualTo(3);
    }

    @Test
    void researchAndBoardStartsHaveSharedPerIpBudgetsAcrossProjects() throws Exception {
        RateLimitFilter filter = filter(60, 5, "");
        AtomicInteger passed = new AtomicInteger();
        String ip = "192.0.2.245";

        assertThat(invoke(filter, "/api/projects/one/research", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/projects/two/prospects/discover", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/projects/three/prospects/p1/draft-message", ip, null, passed).getStatus()).isEqualTo(200);
        MockHttpServletResponse researchDenied = invoke(filter, "/api/projects/four/reply-synthesis", ip, null, passed);
        assertThat(researchDenied.getStatus()).isEqualTo(429);
        assertThat(researchDenied.getHeader("Retry-After")).isNotBlank();

        assertThat(invoke(filter, "/api/projects/one/validation-board-runs", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/projects/two/validation-board-runs", ip, null, passed).getStatus()).isEqualTo(200);
        assertThat(invoke(filter, "/api/projects/three/autonomous/start", ip, null, passed).getStatus()).isEqualTo(200);
        MockHttpServletResponse boardDenied = invoke(filter, "/api/projects/four/validation-board-runs", ip, null, passed);
        assertThat(boardDenied.getStatus()).isEqualTo(429);
        assertThat(boardDenied.getHeader("Retry-After")).isNotBlank();
        assertThat(passed.get()).isEqualTo(6);
    }

    @Test
    void multipleForwardedHeadersAreEvaluatedRightToLeftAndFailClosedOnBlankHeader() throws Exception {
        RateLimitFilter filter = filter(1, 5, "10.0.0.18");
        AtomicInteger passed = new AtomicInteger();

        MockHttpServletRequest req1 = new MockHttpServletRequest("POST", "/api/public/v/test");
        req1.setRemoteAddr("10.0.0.18");
        req1.addHeader("X-Forwarded-For", "203.0.113.1");
        req1.addHeader("X-Forwarded-For", "198.51.100.19");
        MockHttpServletResponse res1 = new MockHttpServletResponse();
        filter.doFilter(req1, res1, (r, s) -> passed.incrementAndGet());
        assertThat(res1.getStatus()).isEqualTo(200);

        // Even with a different first header, the rightmost untrusted hop (198.51.100.19) is rate-limited
        MockHttpServletRequest req2 = new MockHttpServletRequest("POST", "/api/public/v/test");
        req2.setRemoteAddr("10.0.0.18");
        req2.addHeader("X-Forwarded-For", "203.0.113.99");
        req2.addHeader("X-Forwarded-For", "198.51.100.19");
        MockHttpServletResponse res2 = new MockHttpServletResponse();
        filter.doFilter(req2, res2, (r, s) -> passed.incrementAndGet());
        assertThat(res2.getStatus()).isEqualTo(429);

        // Blank rightmost X-Forwarded-For header fails closed to the peer IP rather than trusting leftmost header
        MockHttpServletRequest req3 = new MockHttpServletRequest("POST", "/api/public/v/test");
        req3.setRemoteAddr("10.0.0.18");
        req3.addHeader("X-Forwarded-For", "203.0.113.50");
        req3.addHeader("X-Forwarded-For", " ");
        MockHttpServletResponse res3 = new MockHttpServletResponse();
        filter.doFilter(req3, res3, (r, s) -> passed.incrementAndGet());
        assertThat(res3.getStatus()).isEqualTo(200);

        MockHttpServletRequest req4 = new MockHttpServletRequest("POST", "/api/public/v/test");
        req4.setRemoteAddr("10.0.0.18");
        req4.addHeader("X-Forwarded-For", "203.0.113.51");
        req4.addHeader("X-Forwarded-For", " ");
        MockHttpServletResponse res4 = new MockHttpServletResponse();
        filter.doFilter(req4, res4, (r, s) -> passed.incrementAndGet());
        assertThat(res4.getStatus()).isEqualTo(429);
        assertThat(passed.get()).isEqualTo(2);
    }

    private RateLimitFilter filter(int generalLimit, int ctaLimit, String trustedProxies) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
                "jdbc:h2:mem:filter-" + UUID.randomUUID() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", "");
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        jdbc.execute("CREATE TABLE shared_rate_locks (id INTEGER PRIMARY KEY)");
        for (int i = 0; i < 16; i++) jdbc.update("INSERT INTO shared_rate_locks (id) VALUES (?)", i);
        jdbc.execute("CREATE TABLE shared_rate_buckets (bucket_key VARCHAR(64) PRIMARY KEY, tokens DOUBLE PRECISION NOT NULL, updated_at TIMESTAMP WITH TIME ZONE NOT NULL)");
        RateLimitFilter filter = new RateLimitFilter(new SharedRateLimiter(jdbc, new DataSourceTransactionManager(dataSource)));
        ReflectionTestUtils.setField(filter, "maxRequests", generalLimit);
        ReflectionTestUtils.setField(filter, "maxCtaRequests", ctaLimit);
        ReflectionTestUtils.setField(filter, "maxMcpRequests", 120);
        ReflectionTestUtils.setField(filter, "maxTeamInviteRequests", 5);
        ReflectionTestUtils.setField(filter, "maxTeamAcceptRequests", 10);
        ReflectionTestUtils.setField(filter, "maxAuthRequests", 10);
        filter.configureTrustedProxies(trustedProxies);
        return filter;
    }

    private MockHttpServletResponse invoke(RateLimitFilter filter, String path, String remoteIp,
                                            String forwardedIp, AtomicInteger passed) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.setRemoteAddr(remoteIp);
        if (forwardedIp != null) request.addHeader("X-Forwarded-For", forwardedIp);
        MockHttpServletResponse response = new MockHttpServletResponse();
        FilterChain chain = (req, res) -> passed.incrementAndGet();
        filter.doFilter(request, response, chain);
        return response;
    }
}
