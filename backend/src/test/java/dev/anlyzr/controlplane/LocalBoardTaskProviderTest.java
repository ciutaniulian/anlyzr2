package dev.anlyzr.controlplane;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class LocalBoardTaskProviderTest {

    private LocalBoardTaskProvider provider;

    @BeforeEach
    void setUp() {
        provider = new LocalBoardTaskProvider();
    }

    @Test
    void generatesRichDeterministicOutputForProsecutorRole() throws Exception {
        BoardTaskProvider.ProviderResult result = provider.execute("prosecutor", "AI Legal Assistant", "Law firms");

        assertThat(result.result().summary()).contains("[Adversarial Challenge]");
        assertThat(result.result().arguments()).isNotEmpty();
        assertThat(result.result().arguments()).allMatch(a -> "attack".equals(a.kind()));
        assertThat(result.result().claims()).isNotEmpty();
        assertThat(result.result().claims()).allMatch(c -> c.statement().contains("[Adversarial Challenge]"));
        // Strict invariant: evidence without real URL has empty source fields and is candidate only
        assertThat(result.result().evidence()).allMatch(e -> e.sourceUrl() == null || e.sourceUrl().isEmpty());
        assertThat(result.usage().inputTokens()).isGreaterThan(0);
        assertThat(result.usage().outputTokens()).isGreaterThan(0);
    }

    @Test
    void generatesRichDeterministicOutputForDefenderRole() throws Exception {
        BoardTaskProvider.ProviderResult result = provider.execute("defender", "AI Legal Assistant", "Law firms");

        assertThat(result.result().summary()).contains("[Key Defenses & Rebuttals]");
        assertThat(result.result().arguments()).isNotEmpty();
        assertThat(result.result().arguments()).allMatch(a -> "defense".equals(a.kind()));
        assertThat(result.result().claims()).allMatch(c -> c.statement().contains("[Defensive Assumption]"));
        assertThat(result.result().evidence()).allMatch(e -> e.sourceUrl() == null || e.sourceUrl().isEmpty());
    }

    @Test
    void generatesRichDeterministicOutputForJudgeRole() throws Exception {
        BoardTaskProvider.ProviderResult result = provider.execute("judge", "AI Legal Assistant", "Law firms");

        assertThat(result.result().summary()).contains("[Judicial Recommendation]");
        assertThat(result.result().arguments()).isNotEmpty();
        assertThat(result.result().arguments()).allMatch(a -> "verdict".equals(a.kind()));
        assertThat(result.result().claims()).allMatch(c -> c.statement().contains("[Adjudication Ruling]"));
        assertThat(result.result().evidence()).allMatch(e -> e.sourceUrl() == null || e.sourceUrl().isEmpty());
    }

    @Test
    void generatesRichDeterministicOutputForCustomerAdvocateRole() throws Exception {
        for (String role : List.of("icp_investigator", "customer_advocate")) {
            BoardTaskProvider.ProviderResult result = provider.execute(role, "AI Legal Assistant", "Law firms");

            assertThat(result.result().summary()).contains("[Customer Advocate Analysis]");
            assertThat(result.result().arguments()).isNotEmpty();
            assertThat(result.result().arguments()).allMatch(a -> "unknown".equals(a.kind()));
            assertThat(result.result().claims()).allMatch(c -> c.statement().contains("[AI Hypothesis]"));
            assertThat(result.result().evidence()).allMatch(e -> e.sourceUrl() == null || e.sourceUrl().isEmpty());
        }
    }

    @Test
    void handlesAllStandardTenBoardRolesGracefully() throws Exception {
        List<String> roles = List.of(
            "problem_investigator",
            "icp_investigator",
            "market_investigator",
            "competitive_investigator",
            "distribution_investigator",
            "economics_investigator",
            "prosecutor",
            "defender",
            "judge",
            "experiment_designer"
        );

        for (String role : roles) {
            BoardTaskProvider.ProviderResult result = provider.execute(role, "Test Idea", "Test Customer");
            assertThat(result.result().summary()).isNotBlank();
            assertThat(result.usage().latencyMs()).isGreaterThan(0);
            assertThat(result.result().evidence()).allMatch(e -> e.sourceUrl() == null || e.sourceUrl().isEmpty());
        }
    }

    @Test
    void handlesBlankInputsSafelyWithoutNpe() throws Exception {
        BoardTaskProvider.ProviderResult result = provider.execute("judge", null, "   ");
        assertThat(result.result().summary()).isNotBlank();
        assertThat(result.result().arguments()).isNotEmpty();
    }
}
