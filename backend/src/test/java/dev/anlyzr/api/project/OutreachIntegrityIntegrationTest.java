package dev.anlyzr.api.project;

import dev.anlyzr.domain.campaign.Campaign;
import dev.anlyzr.domain.campaign.CampaignRepository;
import dev.anlyzr.domain.outreach.OutreachMessage;
import dev.anlyzr.domain.outreach.OutreachMessageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.prospect.Prospect;
import dev.anlyzr.domain.prospect.ProspectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=${SPRING_DATASOURCE_URL:jdbc:h2:mem:outreach-integrity;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL}"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class OutreachIntegrityIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired ProspectRepository prospects;
    @Autowired CampaignRepository campaigns;
    @Autowired OutreachMessageRepository messages;
    private final com.fasterxml.jackson.databind.ObjectMapper json = new com.fasterxml.jackson.databind.ObjectMapper();

    @ParameterizedTest
    @ValueSource(strings = {"prospect", "campaign", "missing_edit", "foreign_edit"})
    void messageReferencesMustBelongToItsProject(String reference) throws Exception {
        Fixture own = fixture(), foreign = fixture();
        Map<String,Object> body = messageBody(own);
        switch (reference) {
            case "prospect" -> body.put("prospectId", foreign.prospect().getId());
            case "campaign" -> body.put("campaignId", foreign.campaign().getId());
            case "missing_edit" -> body.put("id", UUID.randomUUID().toString());
            case "foreign_edit" -> body.put("id", message(foreign).getId());
        }
        mvc.perform(post(path(own) + "/outreach-messages").header("Authorization", bearer(own))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().isNotFound());
        assertThat(messages.findByProjectIdOrderByCreatedAtDesc(own.project().getId())).isEmpty();
        assertThat(auditCount(own)).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"message_save", "message_patch", "prospect_state", "prospect_verification", "bulk_action"})
    void invalidWorkflowValuesAreRejectedBeforeMutationOrAudit(String operation) throws Exception {
        Fixture own = fixture();
        String endpoint;
        Map<String,Object> body;
        var method = post(path(own));
        switch(operation) {
            case "message_save" -> {
                endpoint = path(own) + "/outreach-messages";
                body = messageBody(own); body.put("reviewState", "unexpected_state");
                method = post(endpoint);
            }
            case "message_patch" -> {
                endpoint = path(own) + "/outreach-messages/" + message(own).getId();
                body = Map.of("reviewState", "unexpected_state"); method = patch(endpoint);
            }
            case "prospect_state", "prospect_verification" -> {
                endpoint = path(own) + "/prospects/" + own.prospect().getId();
                body = Map.of(operation.equals("prospect_state") ? "state" : "verificationState", "unexpected_state");
                method = patch(endpoint);
            }
            default -> {
                endpoint = path(own) + "/prospects/bulk";
                body = Map.of("prospectIds", java.util.List.of(own.prospect().getId()), "action", "unexpected_action");
                method = post(endpoint);
            }
        }
        mvc.perform(method.header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body))).andExpect(status().isBadRequest());
        assertThat(auditCount(own)).isZero();
        assertThat(prospects.findById(own.prospect().getId()).orElseThrow().getState()).isEqualTo("discovered");
        assertThat(prospects.findById(own.prospect().getId()).orElseThrow().getVerificationState()).isEqualTo("verified");
        assertThat(messages.findByProjectIdOrderByCreatedAtDesc(own.project().getId()))
                .allSatisfy(message -> assertThat(message.getReviewState()).isEqualTo("approved"));
    }

    @Test
    void addToCampaignAttachesOnlySelectedUnboundOrTargetMessagesAndUpdatesReadiness() throws Exception {
        Fixture own = fixture();
        OutreachMessage unbound = message(own); unbound.setCampaignId(null); messages.saveAndFlush(unbound);
        Campaign other = new Campaign(); other.setProjectId(own.project().getId()); other.setName("Other campaign");
        other = campaigns.saveAndFlush(other);
        OutreachMessage otherCampaign = message(own); otherCampaign.setCampaignId(other.getId());
        messages.saveAndFlush(otherCampaign);
        Prospect unselected = new Prospect(); unselected.setProjectId(own.project().getId()); unselected.setCompany("Unselected");
        unselected = prospects.saveAndFlush(unselected);
        OutreachMessage untouched = new OutreachMessage(); untouched.setProjectId(own.project().getId());
        untouched.setProspectId(unselected.getId()); untouched.setSubject("Unselected subject"); untouched.setBody("Unselected body");
        untouched.setReviewState("approved"); untouched = messages.saveAndFlush(untouched);

        mvc.perform(post(path(own) + "/prospects/bulk").header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("action", "add_to_campaign", "campaignId", own.campaign().getId(),
                        "prospectIds", java.util.List.of(own.prospect().getId())))))
                .andExpect(status().isOk());
        assertThat(messages.findById(unbound.getId()).orElseThrow().getCampaignId()).isEqualTo(own.campaign().getId());
        assertThat(messages.findById(otherCampaign.getId()).orElseThrow().getCampaignId()).isEqualTo(other.getId());
        assertThat(messages.findById(untouched.getId()).orElseThrow().getCampaignId()).isNull();
        assertThat(campaigns.findById(own.campaign().getId()).orElseThrow().getReadyProspectIds()).containsExactly(own.prospect().getId());
        assertThat(campaigns.findById(other.getId()).orElseThrow().getReadyProspectIds()).isEmpty();
        assertThat(auditCount(own)).isEqualTo(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"campaign", "prospect"})
    void bulkAssignmentRejectsForeignReferencesWithoutPartialAttachment(String reference) throws Exception {
        Fixture own = fixture(), foreign = fixture();
        OutreachMessage unbound = message(own); unbound.setCampaignId(null); messages.saveAndFlush(unbound);
        String campaignId = reference.equals("campaign") ? foreign.campaign().getId() : own.campaign().getId();
        var ids = reference.equals("prospect") ? java.util.List.of(own.prospect().getId(), foreign.prospect().getId())
                : java.util.List.of(own.prospect().getId());
        mvc.perform(post(path(own) + "/prospects/bulk").header("Authorization", bearer(own)).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("action", "add_to_campaign", "campaignId", campaignId, "prospectIds", ids))))
                .andExpect(status().isNotFound());
        assertThat(messages.findById(unbound.getId()).orElseThrow().getCampaignId()).isNull();
        assertThat(auditCount(own)).isZero();
    }

    @Test
    void movingApprovedMessageBackToReviewRemovesCampaignReadiness() throws Exception {
        Fixture own = fixture();
        mvc.perform(post(path(own) + "/outreach-messages").header("Authorization", bearer(own))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(messageBody(own))))
                .andExpect(status().isOk());
        String messageId = messages.findByProjectIdOrderByCreatedAtDesc(own.project().getId()).getFirst().getId();
        mvc.perform(patch(path(own) + "/outreach-messages/" + messageId).header("Authorization", bearer(own))
                .contentType(MediaType.APPLICATION_JSON).content("{\"reviewState\":\"needs_review\"}"))
                .andExpect(status().isOk());
        Campaign campaign = campaigns.findById(own.campaign().getId()).orElseThrow();
        assertThat(campaign.getReadyProspectIds()).doesNotContain(own.prospect().getId());
        assertThat(campaign.getNeedsReviewProspectIds()).contains(own.prospect().getId());
        assertThat(campaign.getRejectedProspectIds()).doesNotContain(own.prospect().getId());
    }

    @ParameterizedTest
    @ValueSource(strings = {"prospect", "campaign"})
    void suppliedReplyReferencesAreValidated(String reference) throws Exception {
        Fixture own = fixture(), foreign = fixture();
        String campaignId = reference.equals("campaign") ? foreign.campaign().getId() : own.campaign().getId();
        String prospectId = reference.equals("prospect") ? foreign.prospect().getId() : own.prospect().getId();
        mvc.perform(post(path(own) + "/campaigns/" + campaignId + "/replies").header("Authorization", bearer(own))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("replies", java.util.List.of(
                        Map.of("label", "positive", "quote", "PRIVATE_REPLY", "prospectId", prospectId))))))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM sources WHERE project_id = ?", Integer.class, own.project().getId())).isZero();
        assertThat(auditCount(own)).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"queued", "sending", "uncertain"})
    void pendingDeliveryFreezesMessageApprovalAndRecipient(String state) throws Exception {
        Fixture own = fixture(); OutreachMessage message = message(own);
        String delivery = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO outreach_delivery_log (id,outreach_message_id,campaign_id,project_id,to_email,status,idempotency_key,approved_subject,approved_body) VALUES (?,?,?,?,?,?,?,?,?)",
                delivery,message.getId(),own.campaign().getId(),own.project().getId(),"buyer@example.test",state,delivery,message.getSubject(),message.getBody());
        Map<String,Object> edit = messageBody(own); edit.put("id",message.getId()); edit.put("body","Unapproved edit");
        mvc.perform(post(path(own)+"/outreach-messages").header("Authorization",bearer(own)).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(edit))).andExpect(status().isConflict());
        mvc.perform(patch(path(own)+"/outreach-messages/"+message.getId()).header("Authorization",bearer(own)).contentType(MediaType.APPLICATION_JSON).content("{\"reviewState\":\"rejected\"}")).andExpect(status().isConflict());
        mvc.perform(patch(path(own)+"/prospects/"+own.prospect().getId()).header("Authorization",bearer(own)).contentType(MediaType.APPLICATION_JSON).content("{\"recipientEmail\":\"other@example.test\",\"verificationState\":\"verified\"}")).andExpect(status().isConflict());
        assertThat(messages.findById(message.getId()).orElseThrow().getBody()).isEqualTo("PRIVATE_BODY");
        assertThat(prospects.findById(own.prospect().getId()).orElseThrow().getRecipientEmail()).isEqualTo("buyer@example.test");
        assertThat(auditCount(own)).isZero();
    }

    @Autowired dev.anlyzr.api.outreach.OutreachDeliveryAttemptService deliveryAttempts;
    @Test void legacyQueueWithoutApprovedSnapshotFailsClosedBeforeProviderReservation() {
        Fixture own=fixture(); OutreachMessage message=message(own); String delivery=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO outreach_delivery_log (id,outreach_message_id,campaign_id,project_id,to_email,status,idempotency_key) VALUES (?,?,?,?,?,'queued',?)", delivery,message.getId(),own.campaign().getId(),own.project().getId(),"buyer@example.test",delivery);
        assertThat(deliveryAttempts.claim(own.project().getId(),delivery,10)).isEqualTo(-1);
        assertThat(jdbc.queryForObject("SELECT status FROM outreach_delivery_log WHERE id = ?",String.class,delivery)).isEqualTo("failed");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM outreach_send_attempts WHERE delivery_id = ?",Long.class,delivery)).isZero();
    }

    private Map<String,Object> messageBody(Fixture own) {
        return new HashMap<>(Map.of("prospectId", own.prospect().getId(), "campaignId", own.campaign().getId(),
                "subject", "PRIVATE_SUBJECT", "body", "PRIVATE_BODY", "reviewState", "approved"));
    }
    private OutreachMessage message(Fixture own) {
        OutreachMessage message = new OutreachMessage(); message.setProjectId(own.project().getId());
        message.setProspectId(own.prospect().getId()); message.setCampaignId(own.campaign().getId());
        message.setSubject("PRIVATE_SUBJECT"); message.setBody("PRIVATE_BODY"); message.setReviewState("approved");
        return messages.saveAndFlush(message);
    }
    private Fixture fixture() {
        User owner = new User(); owner.setName("Owner"); owner.setEmail(UUID.randomUUID() + "@example.test");
        owner.setPassword("unused"); owner.setRole("founder"); owner = users.saveAndFlush(owner);
        Project project = new Project(); project.setUserId(owner.getId()); project.setName("Outreach integrity");
        project.setOriginalIdea("Test idea"); project.setTargetCustomer("Teams"); project = projects.saveAndFlush(project);
        Prospect prospect = new Prospect(); prospect.setProjectId(project.getId()); prospect.setCompany("Private company");
        prospect.setRecipientEmail("buyer@example.test"); prospect.setVerificationState("verified"); prospect = prospects.saveAndFlush(prospect);
        Campaign campaign = new Campaign(); campaign.setProjectId(project.getId()); campaign.setName("Private campaign");
        campaign = campaigns.saveAndFlush(campaign);
        return new Fixture(owner, project, prospect, campaign);
    }
    private String path(Fixture fixture) { return "/api/projects/" + fixture.project().getId(); }
    private String bearer(Fixture fixture) { return "Bearer " + jwt.generateToken(fixture.owner().getId(), fixture.owner().getEmail()); }
    private int auditCount(Fixture fixture) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id = ?", Integer.class, fixture.project().getId());
    }
    private record Fixture(User owner, Project project, Prospect prospect, Campaign campaign) {}
}
