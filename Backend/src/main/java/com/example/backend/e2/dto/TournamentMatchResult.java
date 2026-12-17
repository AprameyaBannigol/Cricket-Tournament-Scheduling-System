package com.example.backend.e2.dto;

import java.time.LocalDateTime;

// resultOpen is true once the match has started, so a result can be entered for it.
public record TournamentMatchResult(
        Long tournamentId, Long fixtureId, Long matchId, Long versionId, String versionName,
        int round, int matchNumber, String team1, String team2, Long stadiumId, String stadium,
        LocalDateTime startTime, LocalDateTime endTime, boolean resultOpen, Result result) {
    // Innings fields are null when an abandoned or no-result match has no score for that team.
    public record Result(Long resultId, String resultType, Integer team1Score, Integer team1Wickets,
            String team1Overs, Integer team2Score, Integer team2Wickets, String team2Overs,
            Long winnerTeamId, String winner, Integer winningMargin, String remarks) {
    }
}
