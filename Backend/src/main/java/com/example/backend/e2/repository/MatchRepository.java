package com.example.backend.e2.repository;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.BinaryOperator;
import java.util.stream.Collectors;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.backend.e2.entity.Match;

public interface MatchRepository extends JpaRepository<Match, Long> {

    @EntityGraph(attributePaths = {"stadium", "fixture", "fixture.team1", "fixture.team2"})
    List<Match> findAllByScheduleVersion_VersionId(Long versionId);

    @EntityGraph(attributePaths = {"stadium", "scheduleVersion", "fixture", "fixture.tournament",
        "fixture.team1", "fixture.team2"})
    @Query("select m from Match m where m.scheduleVersion.tournament.tournamentId = :tournamentId")
    List<Match> findAllByTournamentId(@Param("tournamentId") Long tournamentId);

    // Loads every scheduled match of a tournament in one query and keeps the newest version's match per fixture.
    default Map<Long, Match> findLatestByFixture(Long tournamentId) {
        Comparator<Match> newestVersion = Comparator
            .comparing((Match match) -> match.getScheduleVersion().getCreatedAt(),
                Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(match -> match.getScheduleVersion().getVersionId());
        return findAllByTournamentId(tournamentId).stream()
            .collect(Collectors.toMap(match -> match.getFixture().getFixtureId(), match -> match,
                BinaryOperator.maxBy(newestVersion)));
    }
}
