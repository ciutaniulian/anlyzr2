package dev.anlyzr.api.project.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ResearchRequestDto(
    String query,
    String provider,
    String depth,
    String focus
) {
    public ResearchRequestDto withQuery(String newQuery) {
        return new ResearchRequestDto(newQuery, provider, depth, focus);
    }
}
