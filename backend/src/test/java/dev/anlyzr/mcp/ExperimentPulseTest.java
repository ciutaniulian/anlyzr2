package dev.anlyzr.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import dev.anlyzr.api.project.ProjectDtos.BusinessProjectDto;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ExperimentPulseTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    private BusinessProjectDto project(int visitors) throws Exception {
        return JSON.readValue("""
                {
                  "id":"p",
                  "experiments":[
                    {"id":"unlinked","type":"survey","status":"running"},
                    {"id":"other","type":"survey","status":"running","hypothesisId":"other"},
                    {"id":"test","type":"smoke_test","status":"running","hypothesisId":"h",
                     "decisionRule":{"minimumSampleSize":100,"successThreshold":10}}
                  ],
                  "landingPages":[
                    {"hypothesisId":"unrelated","state":"published","visitorCount":100,"signupCount":100},
                    {"hypothesisId":"h","state":"published","visitorCount":%d,"signupCount":25}
                  ]
                }
                """.formatted(visitors), BusinessProjectDto.class);
    }

    @Test
    void unrelatedTrafficCannotUnlockBuild() throws Exception {
        assertThat(ExperimentPulse.evaluate(project(250), "unlinked"))
                .containsEntry("visitors", 0).containsEntry("buildUnlocked", false);
        assertThat(ExperimentPulse.evaluate(project(250), "other"))
                .containsEntry("visitors", 0).containsEntry("published", false)
                .containsEntry("recommendedVerdict", "TEST_MORE").containsEntry("buildUnlocked", false);
    }

    @Test
    void roundedDisplayCannotUnlockBuild() throws Exception {
        assertThat(ExperimentPulse.evaluate(project(251), null))
                .containsEntry("experimentId", "test").containsEntry("conversionRate", "10.0%")
                .containsEntry("recommendedVerdict", "PIVOT").containsEntry("buildUnlocked", false);
    }

    @Test
    void exactThresholdUnlocksBuildOnlyWithEnoughVisitors() throws Exception {
        assertThat(ExperimentPulse.evaluate(project(250), "test"))
                .containsEntry("recommendedVerdict", "BUILD").containsEntry("buildUnlocked", true);
        assertThat(ExperimentPulse.evaluate(project(99), "test"))
                .containsEntry("recommendedVerdict", "TEST_MORE").containsEntry("buildUnlocked", false);
    }

    @Test
    void numericAndTextThresholdsRoundTripWithoutLosingPrecision() throws Exception {
        var numeric = ConversionThreshold.fromInput(JSON.readTree("12.5"));
        assertThat(numeric.label()).isEqualTo("12.5% CTA conversion");
        assertThat(ConversionThreshold.fromInput(JSON.valueToTree(numeric.label()))).isEqualTo(numeric);
        var precise = JSON.valueToTree("10.0000000000000001% CTA conversion");
        assertThat(ConversionThreshold.fromInput(precise).percent()).isGreaterThan(java.math.BigDecimal.TEN);
        assertThatThrownBy(() -> ConversionThreshold.fromInput(JSON.valueToTree("101%")))
                .isInstanceOf(McpInvalidParamsException.class);
    }

    @Test
    void unknownExperimentDoesNotFallBackToDefault() throws Exception {
        var project = project(250);
        assertThatThrownBy(() -> ExperimentPulse.evaluate(project, "missing"))
                .isInstanceOf(McpInvalidParamsException.class);
    }
}
