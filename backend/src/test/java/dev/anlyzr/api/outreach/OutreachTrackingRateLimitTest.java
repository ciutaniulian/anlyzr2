package dev.anlyzr.api.outreach;

import dev.anlyzr.config.RateLimitFilter;
import dev.anlyzr.config.SharedRateLimiter;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class OutreachTrackingRateLimitTest {
    @ParameterizedTest
    @ValueSource(strings = {"open", "click"})
    void publicTrackingRoutesUseTheSharedIpLimit(String kind) throws Exception {
        SharedRateLimiter limiter = mock(SharedRateLimiter.class);
        when(limiter.consume("general:1.2.3.4", 60)).thenReturn(new SharedRateLimiter.Decision(false, 15));
        RateLimitFilter filter = new RateLimitFilter(limiter);
        ReflectionTestUtils.setField(filter, "maxRequests", 60);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/public/outreach/" + kind + "/" + "a".repeat(43));
        request.setRemoteAddr("1.2.3.4");
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request, response, chain);
        assertThat(response.getStatus()).isEqualTo(429);
        assertThat(response.getHeader("Retry-After")).isEqualTo("15");
        assertThat(chain.getRequest()).isNull();
    }
}
