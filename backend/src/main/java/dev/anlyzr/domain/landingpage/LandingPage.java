package dev.anlyzr.domain.landingpage;

import dev.anlyzr.common.IdGenerator;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "landing_pages")
public class LandingPage implements org.springframework.data.domain.Persistable<String> {
    @Id
    private String id;
    @Column(name = "project_id", nullable = false)
    private String projectId;
    @Column(name = "hypothesis_id")
    private String hypothesisId;
    @Column(unique = true)
    private String slug;
    @Column(nullable = false, columnDefinition = "TEXT")
    private String hypothesis;
    @Column(nullable = false)
    private String audience;
    @Column(nullable = false)
    private String headline;
    @Column(columnDefinition = "TEXT")
    private String subheadline;
    @Column(name = "value_proposition", columnDefinition = "TEXT")
    private String valueProposition;
    @Column(nullable = false)
    private String cta = "Join waitlist";
    @Column(name = "trust_disclaimer_text", columnDefinition = "TEXT")
    private String trustDisclaimerText;
    @Column(name = "pricing_signal")
    private String pricingSignal;
    @Column(name = "success_criteria", columnDefinition = "TEXT")
    private String successCriteria;
    @Column(nullable = false)
    private String state = "draft";
    @Column(name = "visitor_count", nullable = false)
    private int visitorCount = 0;
    @Column(name = "cta_click_count", nullable = false)
    private int ctaClickCount = 0;
    @Column(name = "signup_count", nullable = false)
    private int signupCount = 0;
    @Column(name = "published_at")
    private Instant publishedAt;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "landing_page_trust_elements", joinColumns = @JoinColumn(name = "page_id"))
    @Column(name = "trust_element")
    private List<String> trustElements = new ArrayList<>();

    @ElementCollection(fetch = FetchType.LAZY)
    @org.hibernate.annotations.BatchSize(size = 50)
    @CollectionTable(name = "landing_page_value_prop_bullets", joinColumns = @JoinColumn(name = "page_id"))
    @Column(name = "bullet")
    private List<String> valuePropBullets = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        if (id == null) id = IdGenerator.newId();
        if (createdAt == null) createdAt = Instant.now();
    }

    @Override
    public String getId() { return id; }
    @Override
    @Transient
    public boolean isNew() { return createdAt == null; }
    public void setId(String id) { this.id = id; }
    public String getProjectId() { return projectId; }
    public void setProjectId(String projectId) { this.projectId = projectId; }
    public String getHypothesisId() { return hypothesisId; }
    public void setHypothesisId(String hypothesisId) { this.hypothesisId = hypothesisId; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getHypothesis() { return hypothesis; }
    public void setHypothesis(String hypothesis) { this.hypothesis = hypothesis; }
    public String getAudience() { return audience; }
    public void setAudience(String audience) { this.audience = audience; }
    public String getHeadline() { return headline; }
    public void setHeadline(String headline) { this.headline = headline; }
    public String getSubheadline() { return subheadline; }
    public void setSubheadline(String subheadline) { this.subheadline = subheadline; }
    public String getValueProposition() { return valueProposition; }
    public void setValueProposition(String valueProposition) { this.valueProposition = valueProposition; }
    public String getCta() { return cta; }
    public void setCta(String cta) { this.cta = cta; }
    public String getTrustDisclaimerText() { return trustDisclaimerText; }
    public void setTrustDisclaimerText(String trustDisclaimerText) { this.trustDisclaimerText = trustDisclaimerText; }
    public String getPricingSignal() { return pricingSignal; }
    public void setPricingSignal(String pricingSignal) { this.pricingSignal = pricingSignal; }
    public String getSuccessCriteria() { return successCriteria; }
    public void setSuccessCriteria(String successCriteria) { this.successCriteria = successCriteria; }
    public String getState() { return state; }
    public void setState(String state) { this.state = state; }
    public int getVisitorCount() { return visitorCount; }
    public void setVisitorCount(int visitorCount) { this.visitorCount = visitorCount; }
    public int getCtaClickCount() { return ctaClickCount; }
    public void setCtaClickCount(int ctaClickCount) { this.ctaClickCount = ctaClickCount; }
    public int getSignupCount() { return signupCount; }
    public void setSignupCount(int signupCount) { this.signupCount = signupCount; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public List<String> getTrustElements() { return trustElements; }
    public void setTrustElements(List<String> trustElements) { this.trustElements = trustElements; }
    public List<String> getValuePropBullets() { return valuePropBullets; }
    public void setValuePropBullets(List<String> valuePropBullets) { this.valuePropBullets = valuePropBullets; }
}
