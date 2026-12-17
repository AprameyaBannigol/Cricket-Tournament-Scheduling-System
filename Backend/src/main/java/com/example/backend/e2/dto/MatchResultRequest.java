package com.example.backend.e2.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

// Scores are required for COMPLETED and TIED results. ABANDONED and NO_RESULT matches may
// leave out a team's innings entirely (MatchResultService checks this per result type).
public record MatchResultRequest(
        @NotBlank String resultType,
        @PositiveOrZero Integer team1Score,
        @PositiveOrZero @Max(10) Integer team1Wickets,
        String team1Overs,
        @PositiveOrZero Integer team2Score,
        @PositiveOrZero @Max(10) Integer team2Wickets,
        String team2Overs,
        @Size(max = 1000) String remarks) {
}
