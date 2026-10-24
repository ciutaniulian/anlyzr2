package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.campaign.*;
import dev.anlyzr.domain.outreach.*;
import dev.anlyzr.domain.project.*;
import dev.anlyzr.domain.prospect.*;
import dev.anlyzr.domain.user.*;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"anlyzr.board.worker.enabled=false", "OUTREACH_TRACKING_ENABLED=true",
        "OUTREACH_TRACKING_BASE_URL=https://app.example.test", "OUTREACH_RATE_LIMIT_PER_HOUR=50",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:tracking;DB_CLOSE_DELAY=-1;MODE=PostgreSQL}"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OutreachTrackingIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired CampaignRepository campaigns;
    @Autowired ProspectRepository prospects;
    @Autowired OutreachMessageRepository messages;
    @Autowired DeliveryLogRepository deliveries;
    @Autowired OutreachTrackingService tracking;
    @Autowired CampaignDispatcherService dispatcher;
    @Autowired EmailProperties properties;
    @MockBean EmailService email;
    @MockBean CampaignDeliveryListener listener;

    @Test void optInDispatchesTrackedApprovedContentAndPublicEventsAreDeduplicatedWithoutEvidence() throws Exception {
        Fixture fixture = fixture("Read https://example.test/offer?a=1&b=2. <script>private</script>");
        mvc.perform(get(path(fixture)).header("Authorization", bearer(fixture)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        String plain = tracking.render(fixture.delivery());
        assertThat(plain).doesNotContain("/api/public/outreach").contains("&lt;script&gt;");
        configure(fixture, true);
        dispatcher.sendBatch(fixture.project().getId(), fixture.campaign().getId());
        var html = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(email).sendOutreachEmail(eq("buyer@example.test"), any(), eq("Approved subject"), html.capture(), any(), any());
        assertThat(html.getValue()).contains("https://app.example.test/api/public/outreach/open/", "/api/public/outreach/click/")
                .doesNotContain("buyer@example.test", "<script>");
        String open = token(fixture, "open"), click = token(fixture, "click");
        for (int i = 0; i < 2; i++) {
            mvc.perform(get("/api/public/outreach/open/" + open)).andExpect(status().isOk())
                    .andExpect(content().contentType(MediaType.IMAGE_GIF)).andExpect(header().string("Cache-Control", "no-store"));
            mvc.perform(get("/api/public/outreach/click/" + click).param("url", "https://attacker.test"))
                    .andExpect(status().isFound()).andExpect(header().string("Location", "https://example.test/offer?a=1&b=2"))
                    .andExpect(header().string("Referrer-Policy", "no-referrer"));
        }
        assertThat(deliveries.findById(fixture.delivery().getId()).orElseThrow()).satisfies(delivery -> {
            assertThat(delivery.getOpenCount()).isEqualTo(1); assertThat(delivery.getClickCount()).isEqualTo(1);
            assertThat(delivery.getStatus()).isEqualTo(DeliveryLog.Status.sent);
        });
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sources WHERE project_id = ?", Integer.class, fixture.project().getId())).isZero();
        String renderedAgain = tracking.render(fixture.delivery());
        assertThat(renderedAgain).contains(open, click);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_tracking_tokens WHERE delivery_id = ?", Integer.class, fixture.delivery().getId())).isEqualTo(2);
    }

    @Test void disablingStopsPreviouslySentCollectionButSavedLinksStillWorkAndExpiryStopsCounting() throws Exception {
        Fixture fixture = fixture("https://example.test/offer"); configure(fixture, true);
        tracking.render(fixture.delivery()); setSent(fixture);
        String open = token(fixture, "open"), click = token(fixture, "click");
        configure(fixture, false);
        mvc.perform(get("/api/public/outreach/click/" + click)).andExpect(status().isFound());
        tracking.observe(open, "open");
        assertThat(deliveries.findById(fixture.delivery().getId()).orElseThrow().getClickCount()).isZero();
        assertThat(deliveries.findById(fixture.delivery().getId()).orElseThrow().getOpenCount()).isZero();
        assertThat(tracking.render(fixture.delivery())).doesNotContain("/api/public/outreach");
        configure(fixture, true);
        jdbc.update("UPDATE outreach_tracking_tokens SET expires_at = ? WHERE delivery_id = ?", Timestamp.from(Instant.now().minusSeconds(1)), fixture.delivery().getId());
        tracking.observe(open, "open"); tracking.observe(click, "click");
        assertThat(deliveries.findById(fixture.delivery().getId()).orElseThrow().getOpenCount()).isZero();
        assertThat(deliveries.findById(fixture.delivery().getId()).orElseThrow().getClickCount()).isZero();
    }

    @Test void accountIsolationAuthenticationInvalidTokensAndInvalidPreferenceAreEnforced() throws Exception {
        Fixture own = fixture("Text"), foreign = fixture("Text");
        mvc.perform(get(path(own))).andExpect(status().isUnauthorized());
        mvc.perform(get(path(own)).header("Authorization", bearer(foreign))).andExpect(status().isNotFound());
        mvc.perform(put(path(own)).header("Authorization", bearer(foreign)).contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
                .andExpect(status().isNotFound());
        mvc.perform(put(path(own)).header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/public/outreach/open/invalid")).andExpect(status().isNotFound());
        mvc.perform(get("/api/public/outreach/click/" + "a".repeat(43))).andExpect(status().isNotFound());
    }

    @Test void concurrentObservationsAreBoundedAndDoNotStoreVisitorData() throws Exception {
        Fixture own = fixture("https://example.test/offer"); configure(own, true); tracking.render(own.delivery()); setSent(own);
        String click = token(own, "click");
        try (var pool = Executors.newFixedThreadPool(4)) {
            var work = new java.util.ArrayList<java.util.concurrent.Future<?>>();
            for (int i = 0; i < 12; i++) work.add(pool.submit(() -> tracking.observe(click, "click")));
            for (var result : work) result.get();
        }
        assertThat(deliveries.findById(own.delivery().getId()).orElseThrow().getClickCount()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_tracking_tokens WHERE delivery_id = ? AND first_observed_at IS NOT NULL", Integer.class, own.delivery().getId())).isEqualTo(1);
    }

    @Test void linkCreationIsBoundedAndUnsafeSchemesNeverBecomeRedirects() throws Exception {
        String body = "javascript:alert(1) https://user:password@example.test/private https://bad.test/\\private ";
        for (int i = 0; i < 30; i++) body += "https://example.test/" + i + " ";
        Fixture own = fixture(body); configure(own, true);
        String html = tracking.render(own.delivery());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_tracking_tokens WHERE delivery_id = ?", Integer.class, own.delivery().getId())).isEqualTo(21);
        assertThat(html).doesNotContain("href=\"javascript:", "href=\"https://user:", "href=\"https://bad.test/");
        assertThat(OutreachTrackingService.validDestination("https://example.test/\r\nHeader:bad")).isFalse();
    }

    @Test void queuedEmailsDoNotCollectAndUnavailableServerCannotBeEnabled() throws Exception {
        Fixture own = fixture("https://example.test/offer"); configure(own, true); tracking.render(own.delivery());
        tracking.observe(token(own, "open"), "open");
        assertThat(deliveries.findById(own.delivery().getId()).orElseThrow().getOpenCount()).isZero();
        org.springframework.test.util.ReflectionTestUtils.setField(properties, "outreachTrackingEnabled", false);
        try {
            mvc.perform(put(path(own)).header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON)
                    .content("{\"enabled\":true}")).andExpect(status().isConflict());
            assertThat(tracking.render(own.delivery())).doesNotContain("/api/public/outreach");
        } finally { org.springframework.test.util.ReflectionTestUtils.setField(properties, "outreachTrackingEnabled", true); }
    }

    private void configure(Fixture own, boolean enabled) throws Exception {
        mvc.perform(put(path(own)).header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"enabled\":" + enabled + "}")).andExpect(status().isOk());
    }
    private void setSent(Fixture own) { jdbc.update("UPDATE outreach_delivery_log SET status = 'sent' WHERE id = ?", own.delivery().getId()); }
    private String token(Fixture own, String kind) { return jdbc.queryForObject("SELECT token FROM outreach_tracking_tokens WHERE delivery_id = ? AND kind = ?", String.class, own.delivery().getId(), kind); }
    private String path(Fixture own) { return "/api/projects/" + own.project().getId() + "/campaigns/" + own.campaign().getId() + "/tracking"; }
    private String bearer(Fixture own) { return "Bearer " + jwt.generateToken(own.owner().getId(), own.owner().getEmail()); }
    private Fixture fixture(String body) {
        User owner = new User(); owner.setName("Tracking owner"); owner.setEmail(UUID.randomUUID() + "@example.test"); owner.setPassword("unused"); owner.setRole("founder"); owner = users.saveAndFlush(owner);
        Project project = new Project(); project.setUserId(owner.getId()); project.setName("Tracking"); project.setOriginalIdea("Test"); project.setTargetCustomer("Teams"); project = projects.saveAndFlush(project);
        Prospect prospect = new Prospect(); prospect.setProjectId(project.getId()); prospect.setCompany("Company"); prospect.setRecipientEmail("buyer@example.test"); prospect.setVerificationState("verified"); prospect = prospects.saveAndFlush(prospect);
        Campaign campaign = new Campaign(); campaign.setProjectId(project.getId()); campaign.setName("Tracking"); campaign.setStatus("approved"); campaign = campaigns.saveAndFlush(campaign);
        OutreachMessage message = new OutreachMessage(); message.setProjectId(project.getId()); message.setCampaignId(campaign.getId()); message.setProspectId(prospect.getId()); message.setSubject("Approved subject"); message.setBody(body); message.setReviewState("approved"); message = messages.saveAndFlush(message);
        DeliveryLog delivery = new DeliveryLog(); delivery.setProjectId(project.getId()); delivery.setCampaignId(campaign.getId()); delivery.setOutreachMessageId(message.getId()); delivery.setToEmail("buyer@example.test"); delivery.setIdempotencyKey(UUID.randomUUID().toString()); delivery.setApprovedBody(body); delivery.setApprovedSubject(message.getSubject()); delivery = deliveries.saveAndFlush(delivery);
        return new Fixture(owner, project, campaign, delivery);
    }
    private record Fixture(User owner, Project project, Campaign campaign, DeliveryLog delivery) {}
}
