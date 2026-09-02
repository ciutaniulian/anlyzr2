package dev.analyzr.api.auth;

import dev.analyzr.common.IdGenerator;
import dev.analyzr.domain.subscription.Subscription;
import dev.analyzr.domain.subscription.SubscriptionRepository;
import dev.analyzr.domain.user.User;
import dev.analyzr.domain.user.UserRepository;
import dev.analyzr.security.AuthenticatedUser;
import dev.analyzr.security.JwtUtil;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AuthController(UserRepository userRepository, SubscriptionRepository subscriptionRepository,
                          PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    // Request/Response DTOs as records
    public record RegisterRequest(
        @NotBlank(message = "Name is required") @Size(max = 255) String name,
        @NotBlank(message = "Email is required") @Email(message = "Must be a valid email") String email,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters") String password
    ) {}

    public record LoginRequest(
        @NotBlank(message = "Email is required") @Email(message = "Must be a valid email") String email,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters") String password
    ) {}

    public record AuthResponse(AuthUserDto user, String token, String expiresAt) {}

    public record AuthUserDto(String id, String name, String email, String role, String createdAt) {}

    public record LogoutResponse(boolean success) {}

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@RequestBody @Valid RegisterRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        User user = new User();
        user.setId(IdGenerator.newId());
        user.setName(req.name().trim());
        user.setEmail(normalizedEmail);
        user.setRole("founder");
        user.setPassword(passwordEncoder.encode(req.password()));
        userRepository.save(user);

        // Create free subscription
        Subscription sub = new Subscription();
        sub.setUserId(user.getId());
        sub.setTier("free");
        sub.setCreditsRemaining(25);
        sub.setCreditsTotal(25);
        subscriptionRepository.save(sub);

        return ResponseEntity.status(HttpStatus.CREATED).body(buildAuthResponse(user));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody @Valid LoginRequest req) {
        String normalizedEmail = req.email().trim().toLowerCase();
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (user.getPassword() == null || user.getPassword().isBlank()
                || !passwordEncoder.matches(req.password(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        return ResponseEntity.ok(buildAuthResponse(user));
    }

    @GetMapping("/session")
    public ResponseEntity<AuthResponse> session(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "No active session");
        }
        User user = userRepository.findById(principal.userId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
        return ResponseEntity.ok(buildAuthResponse(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<LogoutResponse> logout() {
        // Stateless JWT — client discards token
        return ResponseEntity.ok(new LogoutResponse(true));
    }

    private AuthResponse buildAuthResponse(User user) {
        String token = jwtUtil.generateToken(user.getId(), user.getEmail());
        Instant expiresAt = Instant.now().plusMillis(jwtUtil.getExpirationMs());
        AuthUserDto userDto = new AuthUserDto(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getCreatedAt() != null ? user.getCreatedAt().toString() : Instant.now().toString()
        );
        return new AuthResponse(userDto, token, expiresAt.toString());
    }
}
