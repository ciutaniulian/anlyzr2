package dev.anlyzr.api.outreach;

import dev.anlyzr.api.auth.EmailService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLog.Status;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.domain.outreach.EmailSuppressionRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CampaignDispatcherServiceTest {

    @Mock private EmailService emailService;
    @Mock private EmailProperties emailProperties;
    @Mock private CampaignRepository campaignRepository;
    @Mock private OutreachMessageRepository outreachMessageRepository;
    @Mock private DeliveryLogRepository deliveryLogRepository;
    @Mock private ProspectRepository prospectRepository;
    @Mock private ApplicationEventPublisher events;
    @Mock private OutreachDeliveryAttemptService attempts;
    @Mock private EmailSuppressionRepository emailSuppressionRepository;

    private CampaignDispatcherService dispatcher;

    @BeforeEach
    void setUp() {
        dispatcher = new CampaignDispatcherService(
                emailService,
                emailProperties,
                campaignRepository,
                outreachMessageRepository,
                deliveryLogRepository,
                prospectRepository,
                events,
                attempts
        );
        dispatcher.setEmailSuppressionRepository(emailSuppressionRepository);
    }

    @Test
    @DisplayName("dispatch throws 404 if campaign does not belong to project")
    void dispatchCampaignNotFound() {
        when(campaignRepository.findById("camp-1")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> dispatcher.dispatch("proj-1", "camp-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("404");
    }

    @Test
    @DisplayName("dispatch throws 400 if campaign is still in draft")
    void dispatchCampaignNotApproved() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("draft");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));

        assertThatThrownBy(() -> dispatcher.dispatch("proj-1", "camp-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("400");
    }

    @Test
    @DisplayName("dispatch throws 400 if no approved messages exist")
    void dispatchNoApprovedMessages() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("approved");

        OutreachMessage draftMsg = new OutreachMessage();
        draftMsg.setId("msg-1");
        draftMsg.setProjectId("proj-1");
        draftMsg.setCampaignId("camp-1");
        draftMsg.setReviewState("draft");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-1", "camp-1"))
                .thenReturn(List.of(draftMsg));

        assertThatThrownBy(() -> dispatcher.dispatch("proj-1", "camp-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("No approved outreach messages");
    }

    @Test
    @DisplayName("dispatch successfully enqueues messages and initiates async batch")
    void dispatchSuccess() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("approved");

        OutreachMessage approvedMsg = new OutreachMessage();
        approvedMsg.setId("msg-1");
        approvedMsg.setProjectId("proj-1");
        approvedMsg.setCampaignId("camp-1");
        approvedMsg.setProspectId("pros-1");
        approvedMsg.setSubject("Validation inquiry");
        approvedMsg.setBody("Quick question regarding workflow.");
        approvedMsg.setReviewState("approved");

        Prospect prospect = new Prospect();
        prospect.setId("pros-1");
        prospect.setProjectId("proj-1");
        prospect.setCompany("Acme Corp");
        prospect.setWebsite("https://acme.com");
        prospect.setSuggestedBuyer("CFO");
        prospect.setRecipientEmail("real.buyer@acme.com");
        prospect.setVerificationState("verified");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-1", "camp-1"))
                .thenReturn(List.of(approvedMsg));
        when(prospectRepository.findById("pros-1")).thenReturn(Optional.of(prospect));
        when(deliveryLogRepository.findByIdempotencyKey(anyString())).thenReturn(Optional.empty());
        when(emailProperties.getProvider()).thenReturn("console");

        CampaignDispatcherService.DispatchStartedDto result = dispatcher.dispatch("proj-1", "camp-1");

        assertThat(result.campaignId()).isEqualTo("camp-1");
        assertThat(result.queuedCount()).isEqualTo(1);
        assertThat(result.status()).isEqualTo("dispatching");

        verify(deliveryLogRepository, times(1)).save(argThat(dl ->
                "real.buyer@acme.com".equals(dl.getToEmail()) &&
                dl.getStatus() == Status.queued &&
                "camp-1".equals(dl.getCampaignId())
        ));
        verify(events).publishEvent(new CampaignDispatcherService.DispatchRequested("proj-1", "camp-1"));
        verify(emailService, never()).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());
    }

    @Test
    @DisplayName("retry schedules previously queued first attempts after a restart")
    void retrySchedulesNeverAttemptedDelivery() {
        DeliveryLog queued = new DeliveryLog();
        queued.setProjectId("proj-1");
        queued.setCampaignId("camp-1");
        queued.setStatus(Status.queued);
        queued.setAttemptCount(0);

        when(emailProperties.getOutreachMaxRetries()).thenReturn(3);
        when(deliveryLogRepository.findQueuedForRetry(eq(3), isNull(), any(Pageable.class))).thenReturn(List.of(queued));

        dispatcher.retryFailed();

        verify(events).publishEvent(new CampaignDispatcherService.DispatchRequested("proj-1", "camp-1"));
    }

    @Test
    @DisplayName("delivery remains queued at the hourly cap and sends when capacity returns")
    void rateLimitedDeliveryRetriesLater() {
        DeliveryLog delivery = new DeliveryLog();
        delivery.setId("delivery-1");
        delivery.setProjectId("proj-1");
        delivery.setCampaignId("camp-1");
        delivery.setOutreachMessageId("msg-1");
        delivery.setApprovedSubject("Question");
        delivery.setApprovedBody("Hello");
        delivery.setToEmail("buyer@acme.com");
        delivery.setIdempotencyKey("delivery-key");
        delivery.setStatus(Status.queued);

        OutreachMessage message = new OutreachMessage();
        message.setId("msg-1");
        message.setSubject("Question");
        message.setBody("Hello");

        when(deliveryLogRepository.findQueuedIdsByCampaignId("camp-1"))
                .thenReturn(List.of("delivery-1"));
        when(deliveryLogRepository.findById("delivery-1")).thenReturn(Optional.of(delivery));
        when(emailProperties.getOutreachRateLimitPerHour()).thenReturn(1);
        when(attempts.claim("proj-1", "delivery-1", 1)).thenReturn(0, 1);
        

        dispatcher.sendBatch("proj-1", "camp-1");

        assertThat(delivery.getStatus()).isEqualTo(Status.queued);
        assertThat(delivery.getAttemptCount()).isZero();
        verify(emailService, never()).sendOutreachEmail(anyString(), any(), anyString(), anyString(), anyString(), any());

        when(emailProperties.getOutreachMaxRetries()).thenReturn(3);
        when(deliveryLogRepository.findQueuedForRetry(eq(3), isNull(), any(Pageable.class))).thenReturn(List.of(delivery));
        dispatcher.retryFailed();
        verify(events).publishEvent(new CampaignDispatcherService.DispatchRequested("proj-1", "camp-1"));

        dispatcher.sendBatch("proj-1", "camp-1");

        verify(attempts).sent("delivery-1", 1);
        verify(emailService).sendOutreachEmail(eq("buyer@acme.com"), any(), eq("Question"), anyString(), eq("delivery-key"), any());
    }

    @Test
    @DisplayName("dispatch rejects an approved message without an explicit verified recipient")
    void dispatchRejectsUnverifiedRecipient() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("approved");

        OutreachMessage message = new OutreachMessage();
        message.setId("msg-1");
        message.setProjectId("proj-1");
        message.setCampaignId("camp-1");
        message.setProspectId("pros-1");
        message.setReviewState("approved");

        Prospect prospect = new Prospect();
        prospect.setId("pros-1");
        prospect.setProjectId("proj-1");
        prospect.setCompany("Acme Corp");
        prospect.setWebsite("https://acme.com");
        prospect.setSuggestedBuyer("CFO");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-1", "camp-1"))
                .thenReturn(List.of(message));
        when(deliveryLogRepository.findByIdempotencyKey(anyString())).thenReturn(Optional.empty());
        when(prospectRepository.findById("pros-1")).thenReturn(Optional.of(prospect));

        assertThatThrownBy(() -> dispatcher.dispatch("proj-1", "camp-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("explicit verified email");
        verify(deliveryLogRepository, never()).save(any());
        verify(emailService, never()).sendOutreachEmail(anyString(), anyString(), anyString(), anyString(), anyString(), any());

        prospect.setRecipientEmail("buyer@acme.com");
        assertThatThrownBy(() -> dispatcher.dispatch("proj-1", "camp-1"))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("explicit verified email");
        verify(deliveryLogRepository, never()).save(any());
    }

    @Test
    @DisplayName("dispatch respects idempotency key to prevent duplicate sends")
    void dispatchIdempotencyPreventsDuplicate() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("approved");

        OutreachMessage approvedMsg = new OutreachMessage();
        approvedMsg.setId("msg-1");
        approvedMsg.setProjectId("proj-1");
        approvedMsg.setCampaignId("camp-1");
        approvedMsg.setProspectId("pros-1");
        approvedMsg.setReviewState("approved");

        DeliveryLog existingLog = new DeliveryLog();
        existingLog.setId("dl-existing");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-1", "camp-1"))
                .thenReturn(List.of(approvedMsg));
        when(deliveryLogRepository.findByIdempotencyKey(anyString())).thenReturn(Optional.of(existingLog));

        CampaignDispatcherService.DispatchStartedDto result = dispatcher.dispatch("proj-1", "camp-1");

        // Queued count is 0 because already dispatched
        assertThat(result.queuedCount()).isEqualTo(0);
        assertThat(result.status()).isEqualTo("complete");
        assertThat(campaign.getStatus()).isEqualTo("complete");
        verifyNoInteractions(events, emailService, attempts);
        verify(deliveryLogRepository, never()).save(argThat(dl -> dl.getId() == null));
    }

    @ParameterizedTest
    @CsvSource({"sent,failed,failed", "opened,clicked,complete", "opened,failed,failed",
            "sent,bounced,failed", "sending,queued,dispatching", "sent,uncertain,needs_review"})
    void batchStatusReflectsTerminalFailuresAndEngagementWithoutResending(Status first, Status second, String expected) {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("dispatching");
        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(deliveryLogRepository.countByCampaignIdAndStatus(eq("camp-1"), any(Status.class)))
                .thenAnswer(call -> List.of(first, second).stream().filter(status -> status == call.getArgument(1)).count());

        dispatcher.sendBatch("proj-1", "camp-1");

        assertThat(campaign.getStatus()).isEqualTo(expected);
        verifyNoInteractions(emailService, attempts, events);
    }

    @Test
    @DisplayName("dispatch skips suppressed or not_interested/bounced prospects without queueing delivery")
    void dispatchSkipsSuppressedOrOptedOutProspects() {
        Campaign campaign = new Campaign();
        campaign.setId("camp-1");
        campaign.setProjectId("proj-1");
        campaign.setStatus("approved");

        OutreachMessage msgSuppressed = new OutreachMessage();
        msgSuppressed.setId("msg-1");
        msgSuppressed.setProjectId("proj-1");
        msgSuppressed.setCampaignId("camp-1");
        msgSuppressed.setProspectId("pros-1");
        msgSuppressed.setSubject("Question");
        msgSuppressed.setBody("Hello");
        msgSuppressed.setReviewState("approved");

        OutreachMessage msgOptedOut = new OutreachMessage();
        msgOptedOut.setId("msg-2");
        msgOptedOut.setProjectId("proj-1");
        msgOptedOut.setCampaignId("camp-1");
        msgOptedOut.setProspectId("pros-2");
        msgOptedOut.setSubject("Question");
        msgOptedOut.setBody("Hello");
        msgOptedOut.setReviewState("approved");

        Prospect suppressedProspect = new Prospect();
        suppressedProspect.setId("pros-1");
        suppressedProspect.setProjectId("proj-1");
        suppressedProspect.setRecipientEmail("bounced@acme.com");
        suppressedProspect.setVerificationState("verified");
        suppressedProspect.setState("contacted");

        Prospect optedOutProspect = new Prospect();
        optedOutProspect.setId("pros-2");
        optedOutProspect.setProjectId("proj-1");
        optedOutProspect.setRecipientEmail("optedout@acme.com");
        optedOutProspect.setVerificationState("verified");
        optedOutProspect.setState("not_interested");

        when(campaignRepository.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(campaignRepository.findByIdForUpdate("camp-1")).thenReturn(Optional.of(campaign));
        when(outreachMessageRepository.findByProjectIdAndCampaignId("proj-1", "camp-1"))
                .thenReturn(List.of(msgSuppressed, msgOptedOut));
        when(deliveryLogRepository.findByIdempotencyKey(anyString())).thenReturn(Optional.empty());
        when(prospectRepository.findById("pros-1")).thenReturn(Optional.of(suppressedProspect));
        when(prospectRepository.findById("pros-2")).thenReturn(Optional.of(optedOutProspect));
        when(emailSuppressionRepository.existsByEmail("bounced@acme.com")).thenReturn(true);

        CampaignDispatcherService.DispatchStartedDto result = dispatcher.dispatch("proj-1", "camp-1");

        assertThat(result.queuedCount()).isZero();
        verify(deliveryLogRepository, never()).save(any());
        verifyNoInteractions(events, emailService);
    }

    @Test
    @DisplayName("retryFailed paginates past 500 rows with retryCursor and wraps around to null on final page")
    void retryFailedPaginatesBeyond500RowsWithRetryCursorAndWrapsAround() {
        when(deliveryLogRepository.findStaleSendingIds(any(), any())).thenReturn(List.of());
        when(emailProperties.getOutreachMaxRetries()).thenReturn(3);

        List<DeliveryLog> firstPage = java.util.stream.IntStream.rangeClosed(1, 500)
                .mapToObj(i -> {
                    DeliveryLog dl = new DeliveryLog();
                    dl.setId(String.format("dl-%04d", i));
                    dl.setProjectId("proj-1");
                    dl.setCampaignId("camp-page-1");
                    dl.setToEmail("p" + i + "@acme.com");
                    dl.setStatus(Status.queued);
                    return dl;
                })
                .toList();

        DeliveryLog tailRow = new DeliveryLog();
        tailRow.setId("dl-0501");
        tailRow.setProjectId("proj-2");
        tailRow.setCampaignId("camp-page-2");
        tailRow.setToEmail("p501@acme.com");
        tailRow.setStatus(Status.queued);

        when(deliveryLogRepository.findQueuedForRetry(eq(3), isNull(), any(Pageable.class)))
                .thenReturn(firstPage);
        when(deliveryLogRepository.findQueuedForRetry(eq(3), eq("dl-0500"), any(Pageable.class)))
                .thenReturn(List.of(tailRow));

        // Tick 1: processes full 500-row page and advances retryCursor to "dl-0500"
        dispatcher.retryFailed();
        verify(deliveryLogRepository).findQueuedForRetry(eq(3), isNull(), any(Pageable.class));
        verify(events).publishEvent(new CampaignDispatcherService.DispatchRequested("proj-1", "camp-page-1"));

        // Tick 2: queries after "dl-0500", processes remaining row (< 500), and resets retryCursor to null
        dispatcher.retryFailed();
        verify(deliveryLogRepository).findQueuedForRetry(eq(3), eq("dl-0500"), any(Pageable.class));
        verify(events).publishEvent(new CampaignDispatcherService.DispatchRequested("proj-2", "camp-page-2"));

        // Tick 3: confirms retryCursor wrapped back to null
        when(deliveryLogRepository.findQueuedForRetry(eq(3), isNull(), any(Pageable.class)))
                .thenReturn(List.of());
        dispatcher.retryFailed();
        verify(deliveryLogRepository, times(2)).findQueuedForRetry(eq(3), isNull(), any(Pageable.class));
    }
}
