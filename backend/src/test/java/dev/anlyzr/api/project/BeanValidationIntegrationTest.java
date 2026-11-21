package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.domain.evidence.Evidence;
import dev.anlyzr.domain.evidence.EvidenceRepository;
import dev.anlyzr.domain.hypothesis.Hypothesis;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.landingpage.LandingPage;
import dev.anlyzr.domain.landingpage.LandingPageRepository;
import dev.anlyzr.domain.project.Project;
import dev.anlyzr.domain.project.ProjectRepository;
import dev.anlyzr.domain.user.User;
import dev.anlyzr.domain.user.UserRepository;
import dev.anlyzr.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "anlyzr.board.worker.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:bean-validation-test;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE;MODE=PostgreSQL"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class BeanValidationIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired JwtUtil jwt;
    @Autowired UserRepository users;
    @Autowired ProjectRepository projects;
    @Autowired LandingPageRepository landingPages;
    @Autowired HypothesisRepository hypotheses;
    @Autowired EvidenceRepository evidenceRepository;

    private final ObjectMapper json = new ObjectMapper();

    @Test
    void validatesPublicAndProjectPayloadsWithoutBreakingValidOptionalContracts() throws Exception {
        User owner = new User();
        owner.setEmail("bv-" + UUID.randomUUID() + "@anlyzr.test");
        owner.setName("Validator");
        owner.setRole("founder");
        owner.setPassword("unused");
        owner = users.saveAndFlush(owner);
        String bearer = "Bearer " + jwt.generateToken(owner.getId(), owner.getEmail());

        Project project = new Project();
        project.setUserId(owner.getId());
        project.setName("Validation Project");
        project.setOriginalIdea("Automated validation tests");
        project.setTargetCustomer("Founders");
        project = projects.saveAndFlush(project);

        Hypothesis hyp = new Hypothesis();
        hyp.setProjectId(project.getId());
        hyp.setCategory("demand");
        hyp.setStatement("Founders want faster validation");
        hyp = hypotheses.saveAndFlush(hyp);

        Evidence ev = new Evidence();
        ev.setProjectId(project.getId());
        ev.setSummary("Interview summary");
        ev.setDimension("demand");
        ev.setStatus("user_supplied");
        ev.setStrength("medium");
        ev = evidenceRepository.saveAndFlush(ev);

        LandingPage page = new LandingPage();
        page.setProjectId(project.getId());
        page.setSlug("bv-page-" + UUID.randomUUID().toString().substring(0, 8));
        page.setHypothesis("Demand hypothesis");
        page.setAudience("Founders");
        page.setHeadline("Validation Headline");
        page.setState("published");
        page = landingPages.saveAndFlush(page);

        // 1. Public CTA validation: blank action / oversized notes -> 400; anonymous email=null + valid action -> 200
        mvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("action", " "))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of(
                                "action", "Explore Sandbox",
                                "notes", "x".repeat(4001)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(post("/api/public/v/" + page.getSlug() + "/conversion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":null,\"action\":\"Explore Sandbox\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 2. Public custom-domain view: {"domain": null} returns 404 (not 500 NPE); oversized domain returns 400
        mvc.perform(post("/api/public/custom-domain/view")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"domain\":null}"))
                .andExpect(status().isNotFound());

        mvc.perform(post("/api/public/custom-domain/view")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("domain", "a".repeat(256)))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 3. Public custom-domain /cta and /api/public/cta reject blank action -> 400
        for (String path : List.of("/api/public/custom-domain/conversion", "/api/public/custom-domain/cta", "/api/public/cta")) {
            mvc.perform(post(path)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"action\":\"\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.status").value(400));
        }

        // 4. Custom domain creation rejects blank or >255 domain -> 400
        mvc.perform(post("/api/projects/" + project.getId() + "/domains")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"domain\":\"  \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 5. Negative landing page metrics -> 400
        mvc.perform(post("/api/projects/" + project.getId() + "/landing-pages/" + page.getId() + "/metrics")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"visitors\":-1,\"signups\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 6. Replaced Map<String, String> endpoints reject missing/blank required keys with 400 (not 404/409/500)
        mvc.perform(post("/api/projects/" + project.getId() + "/evidence/" + ev.getId() + "/attach")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(patch("/api/projects/" + project.getId() + "/hypotheses/" + hyp.getId() + "/status")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 7. Replies reject empty list or blank label -> 400
        mvc.perform(post("/api/projects/" + project.getId() + "/campaigns/none/replies")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"replies\":[]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(post("/api/projects/" + project.getId() + "/campaigns/none/replies")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"replies\":[{\"label\":\"\"}]}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        // 8. EditIcpModal empty-string contract remains 200 OK
        mvc.perform(patch("/api/projects/" + project.getId() + "/icp")
                        .header("Authorization", bearer)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"companySize\":\"\",\"likelyPain\":\"\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(project.getId()));
    }
}
