package com.example.backend.e2.repository;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import com.example.backend.e2.entity.Match;

public interface MatchRepository extends JpaRepository<Match, Long> {

    @EntityGraph(attributePaths = {"stadium", "fixture", "fixture.team1", "fixture.team2"})
    List<Match> findAllByScheduleVersion_VersionId(Long versionId);

    @EntityGraph(attributePaths = {
        "stadium", "fixture", "fixture.team1", "fixture.team2", "scheduleVersion"})
    List<Match> findAllByScheduleVersion_Tournament_TournamentId(Long tournamentId);

    // Each schedule version has its own match for a fixture; the newest version is the current one.
    default Map<Long, Match> findLatestByFixtureId(Long tournamentId) {
        Map<Long, Match> latest = new HashMap<>();
        for (Match match : findAllByScheduleVersion_Tournament_TournamentId(tournamentId)) {
            LocalDateTime createdAt = match.getScheduleVersion().getCreatedAt();
            latest.merge(match.getFixture().getFixtureId(), match, (current, other) ->
                createdAt.isAfter(current.getScheduleVersion().getCreatedAt()) ? other : current);
        }
        return latest;
    }
}
