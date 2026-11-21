package dev.anlyzr.domain.outreach;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.Locale;

@Entity
@Table(
    name = "email_suppressions",
    uniqueConstraints = @UniqueConstraint(name = "uq_email_suppressions_email", columnNames = "email")
)
public class EmailSuppression {

    @Id
    private String id;

    @Column(nullable = false, unique = true, length = 255)
    private String email;

    @Column(nullable = false, length = 50)
    private String reason;

    @Column(nullable = false, length = 100)
    private String source;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public EmailSuppression() {}

    public EmailSuppression(String email, String reason, String source) {
        this.email = normalizeEmail(email);
        this.reason = reason;
        this.source = source;
    }

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (email != null) email = normalizeEmail(email);
        if (createdAt == null) createdAt = Instant.now();
    }

    public static String normalizeEmail(String raw) {
        if (raw == null) return null;
        String trimmed = raw.trim().toLowerCase(Locale.ROOT);
        return trimmed.isEmpty() ? null : trimmed;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = normalizeEmail(email); }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
