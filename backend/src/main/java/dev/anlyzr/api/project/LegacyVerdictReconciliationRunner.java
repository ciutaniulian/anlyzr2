package dev.anlyzr.api.project;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.List;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Run with the legacy-verdict-reconcile profile and a non-web Spring application. */
@Component
@Profile("legacy-verdict-reconcile")
public class LegacyVerdictReconciliationRunner implements ApplicationRunner {
    private final LegacyVerdictReconciliation reconciliation;
    private final ObjectMapper json;

    public LegacyVerdictReconciliationRunner(LegacyVerdictReconciliation reconciliation, ObjectMapper json) {
        this.reconciliation = reconciliation;
        this.json = json;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        String mode = option(args, "anlyzr.legacy-verdicts.mode", "preview");
        if (!List.of("preview", "apply").contains(mode)) throw new IllegalArgumentException("mode must be preview or apply");
        String projectId = option(args, "anlyzr.legacy-verdicts.project-id", null);
        Instant expected = null;
        String timestamp = option(args, "anlyzr.legacy-verdicts.expected-updated-at", null);
        if (timestamp != null) expected = Instant.parse(timestamp);
        if ("apply".equals(mode) && (projectId == null || expected == null))
            throw new IllegalArgumentException("Apply requires project-id and expected-updated-at from preview");
        List<String> ids = projectId == null ? reconciliation.candidateIds() : List.of(projectId);
        for (String id : ids) {
            System.out.println(json.writeValueAsString(reconciliation.review(id, "apply".equals(mode), expected)));
        }
    }

    private static String option(ApplicationArguments args, String name, String fallback) {
        List<String> values = args.getOptionValues(name);
        return values == null || values.isEmpty() ? fallback : values.get(0);
    }
}
