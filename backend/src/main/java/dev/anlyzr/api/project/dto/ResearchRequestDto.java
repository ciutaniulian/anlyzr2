package dev.anlyzr.api.project.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ResearchRequestDto(
    @Size(max = 1000, message = "Query must be 1000 characters or fewer") String query,
    @Size(max = 50, message = "Provider must be 50 characters or fewer") String provider,
    @Size(max = 50, message = "Depth must be 50 characters or fewer") String depth,
    @Size(max = 500, message = "Focus must be 500 characters or fewer") String focus
) {}
