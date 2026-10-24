package dev.anlyzr.research;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

public class TavilySearchDto {

    public record SearchRequest(
        @JsonProperty("api_key") String apiKey,
        String query,
        @JsonProperty("search_depth") String searchDepth,
        @JsonProperty("include_answer") boolean includeAnswer,
        @JsonProperty("max_results") int maxResults
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SearchResponse(
        String answer,
        String query,
        @JsonProperty("response_time") Double responseTime,
        List<SearchResultItem> results
    ) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SearchResultItem(
        String title,
        String url,
        String content,
        Double score,
        @JsonProperty("published_date") String publishedDate
    ) {}
}
