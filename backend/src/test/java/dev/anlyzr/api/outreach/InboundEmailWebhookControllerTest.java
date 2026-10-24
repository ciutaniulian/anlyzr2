package dev.anlyzr.api.outreach;

import dev.anlyzr.api.project.ProjectService;
import dev.anlyzr.config.EmailProperties;
import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.DeliveryLog;
import dev.anlyzr.domain.outreach.DeliveryLogRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.reply.InboundReplyRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InboundEmailWebhookControllerTest {
    @Mock EmailProperties config;
    @Mock CampaignRepository campaigns;
    @Mock DeliveryLogRepository deliveries;
    @Mock OutreachMessageRepository messages;
    @Mock InboundReplyRepository receipts;
    @Mock ProjectService projects;
    InboundEmailWebhookController controller;

    @BeforeEach void setup() {
        controller = new InboundEmailWebhookController(config, campaigns, deliveries, messages, receipts, projects);
    }

    @Test void rejectsMissingSecret() {
        when(config.isOutreachInboundWebhookEnabled()).thenReturn(true);
        when(config.getOutreachInboundWebhookSecret()).thenReturn("secret");
        assertThatThrownBy(() -> inbound("wrong", "buyer@example.com", "Message-ID: <one>\n", "Interested"))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(projects);
    }

    @Test void recordsOneMatchedReplyOnce() throws Exception {
        when(config.isOutreachInboundWebhookEnabled()).thenReturn(true);
        when(config.getOutreachInboundWebhookSecret()).thenReturn("secret");
        when(config.getOutreachReplyDomain()).thenReturn("replies.example.com");
        Campaign campaign = new Campaign(); campaign.setId("camp-1"); campaign.setProjectId("proj-1");
        when(campaigns.findById("camp-1")).thenReturn(Optional.of(campaign));
        DeliveryLog delivery = new DeliveryLog();
        delivery.setToEmail("buyer@example.com"); delivery.setStatus(DeliveryLog.Status.sent);
        delivery.setOutreachMessageId("msg-1");
        when(deliveries.findByCampaignIdOrderByCreatedAtDesc("camp-1")).thenReturn(List.of(delivery));
        OutreachMessage message = new OutreachMessage();
        message.setProjectId("proj-1"); message.setCampaignId("camp-1"); message.setProspectId("pros-1");
        when(messages.findById("msg-1")).thenReturn(Optional.of(message));
        assertThat(inbound("secret", "Buyer <buyer@example.com>", "Message-ID: <one>\n", "Too expensive for us").getStatusCode().is2xxSuccessful()).isTrue();
        verify(projects).recordInboundReply(eq("proj-1"), eq("camp-1"), argThat(r ->
                r.label().equals("price_concern") && r.prospectId().equals("pros-1") && r.quote().equals("Too expensive for us")));
        when(receipts.existsById(anyString())).thenReturn(true);
        inbound("secret", "buyer@example.com", "Message-ID: <one>\n", "Too expensive for us");
        verify(projects, times(1)).recordInboundReply(anyString(), anyString(), any());
    }

    @Test void ignoresUnknownSenderAndNeverCountsQuotedPositiveText() throws Exception {
        when(config.isOutreachInboundWebhookEnabled()).thenReturn(true);
        when(config.getOutreachInboundWebhookSecret()).thenReturn("secret");
        when(config.getOutreachReplyDomain()).thenReturn("replies.example.com");
        Campaign campaign = new Campaign(); campaign.setId("camp-1"); campaign.setProjectId("proj-1");
        when(campaigns.findById("camp-1")).thenReturn(Optional.of(campaign));
        when(deliveries.findByCampaignIdOrderByCreatedAtDesc("camp-1")).thenReturn(List.of());
        inbound("secret", "stranger@example.com", "Message-ID: <two>\n", "Interested");
        verifyNoInteractions(projects);
        assertThat(InboundEmailWebhookController.classify("not interested, thank you")).isEqualTo("negative");
    }

    private org.springframework.http.ResponseEntity<Void> inbound(String key, String from, String headers, String text) throws Exception {
        return controller.handleInboundReply(key, from, "reply+camp-1@replies.example.com", headers, text, null);
    }
}
