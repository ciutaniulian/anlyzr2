package dev.anlyzr.api.auth;

import dev.anlyzr.config.SharedRateLimiter;
import dev.anlyzr.security.AuthenticatedUser;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth/mcp-device")
public class McpDeviceAuthController {

    private final McpDeviceAuthService deviceAuthService;
    private final SharedRateLimiter rateLimiter;

    @Value("${anlyzr.auth.mcp-device.start-max-requests:15}")
    private int maxStartRequestsPerMinute = 15;

    @Value("${anlyzr.auth.mcp-device.approve-max-requests:20}")
    private int maxApproveRequestsPerMinute = 20;

    @Value("${anlyzr.auth.mcp-device.token-max-requests:60}")
    private int maxTokenRequestsPerMinute = 60;

    @Autowired
    public McpDeviceAuthController(
            McpDeviceAuthService deviceAuthService,
            @Autowired(required = false) SharedRateLimiter rateLimiter
    ) {
        this.deviceAuthService = deviceAuthService;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/start")
    public ResponseEntity<McpDeviceAuthService.StartDeviceAuthResponse> start(
            @RequestBody(required = false) McpDeviceAuthService.StartDeviceAuthRequest request,
            HttpServletRequest servletRequest
    ) {
        String ip = servletRequest != null && servletRequest.getRemoteAddr() != null
                ? servletRequest.getRemoteAddr() : "unknown";
        enforceRateLimit("mcp-device-start:" + ip, maxStartRequestsPerMinute,
                "Too many device authorization requests. Please wait before starting another login.");
        return ResponseEntity.ok(deviceAuthService.startChallenge(request));
    }

    @GetMapping({"/verify", "/info"})
    public ResponseEntity<McpDeviceAuthService.DeviceChallengeInfoResponse> verifyByQuery(
            @AuthenticationPrincipal AuthenticatedUser authUser,
            @RequestParam(name = "code", required = false) String code,
            @RequestParam(name = "userCode", required = false) String userCode
    ) {
        if (authUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        enforceRateLimit("mcp-device-verify:" + authUser.userId(), maxApproveRequestsPerMinute,
                "Too many verification requests. Please slow down.");
        String targetCode = (code != null && !code.isBlank()) ? code : userCode;
        return ResponseEntity.ok(deviceAuthService.inspectChallenge(targetCode));
    }

    @GetMapping("/challenges/{userCode}")
    public ResponseEntity<McpDeviceAuthService.DeviceChallengeInfoResponse> verifyByPath(
            @AuthenticationPrincipal AuthenticatedUser authUser,
            @PathVariable String userCode
    ) {
        if (authUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        enforceRateLimit("mcp-device-verify:" + authUser.userId(), maxApproveRequestsPerMinute,
                "Too many verification requests. Please slow down.");
        return ResponseEntity.ok(deviceAuthService.inspectChallenge(userCode));
    }

    @PostMapping("/approve")
    public ResponseEntity<McpDeviceAuthService.ApproveDeviceAuthResponse> approve(
            @AuthenticationPrincipal AuthenticatedUser authUser,
            @RequestBody McpDeviceAuthService.ApproveDeviceAuthRequest request
    ) {
        if (authUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        enforceRateLimit("mcp-device-approve:" + authUser.userId(), maxApproveRequestsPerMinute,
                "Too many device approval attempts. Please try again later.");
        return ResponseEntity.ok(deviceAuthService.decideChallenge(authUser.userId(), request));
    }

    @PostMapping("/token")
    public ResponseEntity<McpDeviceAuthService.DeviceTokenResponse> token(
            @RequestBody(required = false) McpDeviceAuthService.DeviceTokenRequest request,
            HttpServletRequest servletRequest
    ) {
        String ip = servletRequest != null && servletRequest.getRemoteAddr() != null
                ? servletRequest.getRemoteAddr() : "unknown";
        enforceRateLimit("mcp-device-token:" + ip, maxTokenRequestsPerMinute,
                "Too many device token polling requests. Please slow down.");
        return deviceAuthService.exchangeToken(request);
    }

    private void enforceRateLimit(String key, int capacity, String message) {
        if (rateLimiter == null) {
            return;
        }
        SharedRateLimiter.Decision decision = rateLimiter.consume(key, capacity);
        if (!decision.allowed()) {
            HttpHeaders headers = new HttpHeaders();
            headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(decision.retryAfterSeconds()));
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, message) {
                @Override
                public HttpHeaders getHeaders() {
                    return headers;
                }
            };
        }
    }
}
