package dev.anlyzr.research;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/research")
public class ResearchStatusController {
    private final TavilySearchClient tavilyClient;
    private final BedrockMarketResearchClient bedrockClient;

    @Autowired
    public ResearchStatusController(
            TavilySearchClient tavilyClient,
            @Autowired(required = false) BedrockMarketResearchClient bedrockClient
    ) {
        this.tavilyClient = tavilyClient;
        this.bedrockClient = bedrockClient;
    }

    public ResearchStatusController(TavilySearchClient tavilyClient) {
        this(tavilyClient, null);
    }

    public record Status(String state, boolean externalAvailable, boolean syntheticAvailable) {}

    @GetMapping("/status")
    public Status status() {
        boolean configured = bedrockClient != null && bedrockClient.isSelected()
                ? bedrockClient.isConfigured()
                : tavilyClient != null && tavilyClient.isConfigured();
        return new Status(configured ? "configured" : "unavailable", configured, true);
    }
}
