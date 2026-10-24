package dev.anlyzr.research;

import dev.anlyzr.api.project.dto.ResearchRequestDto;
import dev.anlyzr.domain.evidence.*;
import dev.anlyzr.domain.hypothesis.HypothesisRepository;
import dev.anlyzr.domain.project.Project;
import org.junit.jupiter.api.Test;
import java.util.List;
import java.util.Optional;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BedrockResearchProvenanceTest {
    @Test void providerCitationIsDiscoveredAndInferredNeverRetrievedOrObserved() {
        BedrockMarketResearchClient client = mock(BedrockMarketResearchClient.class);
        SourceRepository sources = mock(SourceRepository.class);
        ClaimRepository claims = mock(ClaimRepository.class);
        EvidenceRepository evidence = mock(EvidenceRepository.class);
        HypothesisRepository hypotheses = mock(HypothesisRepository.class);
        var engine = new MarketResearchEngine(mock(TavilySearchClient.class), client,
                new SimulatedMarketResearchProvider(), sources, claims, evidence, hypotheses,
                mock(HypothesisEvidenceLinkRepository.class));
        Project project = new Project();
        project.setId("p1"); project.setName("QA"); project.setOriginalIdea("QA tooling"); project.setTargetCustomer("Teams");
        when(client.isSelected()).thenReturn(true);
        when(client.search(anyString(), any(), any(), any())).thenReturn(Optional.of(
                new BedrockMarketResearchClient.ResearchResponse("q", "Cited synthesis", List.of(
                        new BedrockMarketResearchClient.ResearchResultItem("Report", "https://example.com/report",
                                "AWS web-search cited synthesis (not a source quotation): Findings", "", 0.5)), 100, 20)));
        when(hypotheses.findCurrentByProjectId("p1")).thenReturn(Optional.empty());
        when(sources.findByProjectIdAndUrl(anyString(), anyString())).thenReturn(Optional.empty());
        when(sources.save(any())).thenAnswer(call -> { Source source = call.getArgument(0); source.setId("s1"); return source; });
        when(claims.save(any())).thenAnswer(call -> { Claim claim = call.getArgument(0); claim.setId("c1"); return claim; });
        when(evidence.save(any())).thenAnswer(call -> call.getArgument(0));
        var result = engine.executeResearch(project, new ResearchRequestDto("q", "auto", "basic", "demand"));
        assertThat(result.sourcesCount()).isEqualTo(1);
        assertThat(result.summaryMessage()).contains("not been independently verified");
        verify(sources).save(argThat(source -> "discovered".equals(source.getStatus())));
        verify(evidence).save(argThat(item -> "inferred".equals(item.getStatus())
                && "external_research".equals(item.getEvidenceKind()) && "s1".equals(item.getSourceId())));
    }

    @Test void incompatibleSelectedBedrockDoesNotAdvertiseOtherConfiguredProvider() {
        var bedrock = mock(BedrockMarketResearchClient.class);
        var tavily = mock(TavilySearchClient.class);
        when(bedrock.isSelected()).thenReturn(true);
        when(bedrock.isConfigured()).thenReturn(false);
        var status = new ResearchStatusController(tavily, bedrock).status();
        assertThat(status.state()).isEqualTo("unavailable");
        assertThat(status.externalAvailable()).isFalse();
        verifyNoInteractions(tavily);
    }
}
