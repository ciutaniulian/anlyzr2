package dev.anlyzr.api.swot;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:swot;DB_CLOSE_DELAY=-1;MODE=PostgreSQL")
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class SwotIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired ObjectMapper json;
    @Autowired SwotService service;
    @Autowired dev.anlyzr.mcp.McpToolRegistry mcp;
    String owner, member, outsider, project, otherProject, evidence;
    String path;

    @BeforeEach
    void fixture() {
        owner = UUID.randomUUID().toString(); member = UUID.randomUUID().toString(); outsider = UUID.randomUUID().toString();
        project = UUID.randomUUID().toString(); otherProject = UUID.randomUUID().toString(); evidence = UUID.randomUUID().toString();
        for (String actor : List.of(owner, member, outsider))
            jdbc.update("INSERT INTO users (id,name,email,password) VALUES (?,'Test',?,'test')", actor, actor + "@example.test");
        jdbc.update("INSERT INTO subscriptions (id,user_id,tier,credits_remaining,credits_total) VALUES (?,?,'team',2500,2500)", UUID.randomUUID().toString(), owner);
        jdbc.update("INSERT INTO team_memberships (id,owner_user_id,member_user_id,joined_at) VALUES (?,?,?,CURRENT_TIMESTAMP)", UUID.randomUUID().toString(), owner, member);
        for (String id : List.of(project, otherProject))
            jdbc.update("INSERT INTO projects (id,user_id,name,original_idea,target_customer) VALUES (?,?,'Test','Test','Test')", id, owner);
        jdbc.update("INSERT INTO evidence (id,project_id,summary,dimension,status) VALUES (?,?,'Interview note','demand','user_supplied')", evidence, project);
        path = "/api/projects/" + project + "/swot";
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, String actor) {
        return request.with(authentication(new UsernamePasswordAuthenticationToken(
                new AuthenticatedUser(actor, "test@example.test", "USER"), null, List.of()))).contentType("application/json");
    }

    String draft(String statement, String evidenceId) throws Exception {
        return json.writeValueAsString(new SwotService.Draft(SwotService.Category.strength, statement, evidenceId));
    }

    @Test
    void membersCanPersistEditAndDeleteWithoutChangingEvidenceProvenance() throws Exception {
        String response = mvc.perform(as(post(path), member).content(draft("Existing distribution", evidence)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$[0].evidenceStatus").value("user_supplied"))
                .andReturn().getResponse().getContentAsString();
        String id = json.readTree(response).get(0).get("id").asText();
        mvc.perform(as(get(path), owner)).andExpect(status().isOk()).andExpect(jsonPath("$[0].statement").value("Existing distribution"));
        mvc.perform(as(put(path + "/" + id + "?version=0"), owner).content(draft("Revised", evidence)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].version").value(1));
        mvc.perform(as(delete(path + "/" + id + "?version=0"), member)).andExpect(status().isConflict());
        mvc.perform(as(delete(path + "/" + id + "?version=1"), member)).andExpect(status().isOk()).andExpect(content().json("[]"));
        assertThat(jdbc.queryForObject("SELECT status FROM evidence WHERE id=?", String.class, evidence)).isEqualTo("user_supplied");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM audit_events WHERE project_id=? AND resource_type='SWOT'", Integer.class, project)).isEqualTo(3);
    }

    @Test
    void deniesForeignReadersAndEvidenceFromAnotherProjectAndInvalidInput() throws Exception {
        mvc.perform(as(get(path), outsider)).andExpect(status().isNotFound());
        mvc.perform(as(post(path), outsider).content(draft("Hidden", null))).andExpect(status().isNotFound());
        String foreignEvidence = UUID.randomUUID().toString();
        jdbc.update("INSERT INTO evidence (id,project_id,summary,dimension) VALUES (?,?,'Private','demand')", foreignEvidence, otherProject);
        mvc.perform(as(post(path), owner).content(draft("Invalid link", foreignEvidence))).andExpect(status().isBadRequest());
        mvc.perform(as(post(path), owner).content(draft("   ", null))).andExpect(status().isBadRequest());
        mvc.perform(as(post(path), owner).content(draft("x".repeat(2001), null))).andExpect(status().isBadRequest());
        mvc.perform(as(post(path), owner).content("{\"category\":\"invalid\",\"statement\":\"Test\"}")).andExpect(status().isBadRequest());
        assertThat(service.list(owner, project)).isEmpty();
    }

    @Test
    void concurrentEditsDoNotOverwriteEachOtherAndRevokedMembersLoseAccess() throws Exception {
        var entry = service.create(owner, project, new SwotService.Draft(SwotService.Category.threat, "Risk", null)).get(0);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first = workers.submit(() -> mvc.perform(as(put(path + "/" + entry.id() + "?version=0"), owner).content(draft("A", null))).andReturn().getResponse().getStatus());
            var second = workers.submit(() -> mvc.perform(as(put(path + "/" + entry.id() + "?version=0"), member).content(draft("B", null))).andReturn().getResponse().getStatus());
            assertThat(List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        }
        jdbc.update("DELETE FROM team_memberships WHERE owner_user_id=? AND member_user_id=?", owner, member);
        mvc.perform(as(get(path), member)).andExpect(status().isNotFound());
        mvc.perform(as(delete(path + "/" + entry.id() + "?version=1"), member)).andExpect(status().isNotFound());
    }

    @Test
    void evidenceAndProjectDeletionLeaveNoDanglingLinks() {
        var entry = service.create(owner, project, new SwotService.Draft(SwotService.Category.opportunity, "Market", evidence)).get(0);
        jdbc.update("DELETE FROM evidence WHERE id=?", evidence);
        assertThat(service.list(owner, project).get(0).evidenceId()).isNull();
        jdbc.update("DELETE FROM projects WHERE id=?", project);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_swot WHERE id=?", Integer.class, entry.id())).isZero();
    }

    @Test
    void mcpSwotUsesSavedStateScopesAndExportsWithoutClaimingVerification() throws Exception {
        var args = json.createObjectNode().put("projectId", project).put("category", "strength")
                .put("statement", "Distribution advantage").put("evidenceId", evidence);
        var readOnly = new dev.anlyzr.mcp.McpSession("read", owner, new org.springframework.web.servlet.mvc.method.annotation.SseEmitter(), java.util.Set.of("mcp:read"), "token");
        assertThat(mcp.executeTool(owner, readOnly, "anlyzr_save_swot_entry", args)).containsEntry("isError", true);
        assertThat(service.list(owner, project)).isEmpty();
        mcp.executeTool(owner, null, "anlyzr_save_swot_entry", args);
        var saved = service.list(owner, project).get(0);
        var result = json.valueToTree(mcp.executeTool(owner, readOnly, "anlyzr_get_swot", args));
        assertThat(result.path("content").get(0).path("text").asText()).contains("user_supplied", "Distribution advantage");
        var export = json.valueToTree(mcp.executeTool(owner, readOnly, "anlyzr_export_build_spec", args.put("force", true)));
        assertThat(export.path("content").get(0).path("text").asText()).contains("SWOT assessments", "Distribution advantage", "user_supplied");
        var invalidUpdate = args.deepCopy().put("entryId", saved.id()).put("version", -1);
        assertThat(org.assertj.core.api.Assertions.catchThrowable(() -> mcp.executeTool(owner, null, "anlyzr_save_swot_entry", invalidUpdate)))
                .isInstanceOf(dev.anlyzr.mcp.McpInvalidParamsException.class);
        var delete = json.createObjectNode().put("projectId", project).put("entryId", saved.id()).put("version", saved.version());
        mcp.executeTool(owner, null, "anlyzr_delete_swot_entry", delete);
        assertThat(service.list(owner, project)).isEmpty();
    }
}
