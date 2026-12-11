package com.example.backend.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Service;

import com.example.backend.dto.MatchFixture;
import com.example.backend.dto.SchedulingResult;
import com.example.backend.dto.TeamDTO;
import com.example.backend.dto.TournamentInputDTO;

@Service
public class FixtureGenerationService {

    // Circle method: the first team stays fixed while the others rotate one place each round.
    public SchedulingResult generateFixtures(TournamentInputDTO tournament) {
        validateTeams(tournament);

        List<TeamDTO> circle = new ArrayList<>(tournament.teams());
        circle.sort(Comparator.comparing(TeamDTO::id));
        if (circle.size() % 2 != 0) {
            circle.add(null); // The team paired with null has a bye that round.
        }

        int rounds = roundCount(tournament.teams().size());
        int lastPosition = circle.size() - 1;
        List<MatchFixture> fixtures = new ArrayList<>();
        for (int round = 1; round <= rounds; round++) {
            for (int i = 0; i < circle.size() / 2; i++) {
                TeamDTO team1 = circle.get(i);
                TeamDTO team2 = circle.get(lastPosition - i);
                if (team1 != null && team2 != null) {
                    fixtures.add(new MatchFixture(round, fixtures.size() + 1,
                        team1.id(), team1.name(), team2.id(), team2.name()));
                }
            }
            circle.add(1, circle.removeLast());
        }

        return new SchedulingResult(
            tournament.tournamentId(),
            SchedulingResult.Status.FIXTURES_GENERATED,
            List.copyOf(fixtures)
        );
    }

    // An odd number of teams needs an extra round because one team sits out each time.
    public static int roundCount(int teamCount) {
        return teamCount % 2 == 0 ? teamCount - 1 : teamCount;
    }

    private void validateTeams(TournamentInputDTO tournament) {
        if (tournament == null || tournament.tournamentId() == null
                || tournament.tournamentId() <= 0 || tournament.teams() == null) {
            throw new IllegalArgumentException("Tournament and teams are required");
        }
        Set<Long> teamIds = new HashSet<>();
        for (TeamDTO team : tournament.teams()) {
            if (team == null || team.id() == null || team.name() == null
                    || team.id() <= 0 || team.name().isBlank()) {
                throw new IllegalArgumentException(
                    "Each team requires a positive ID and nonblank name");
            }
            if (!teamIds.add(team.id())) {
                throw new IllegalArgumentException("Team IDs must be unique");
            }
        }
        if (teamIds.size() < 2) {
            throw new IllegalArgumentException("At least two teams are required");
        }
    }
}
