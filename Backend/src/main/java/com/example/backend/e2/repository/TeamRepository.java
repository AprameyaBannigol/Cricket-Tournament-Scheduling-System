package com.example.backend.e2.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.backend.e2.entity.Team;

public interface TeamRepository extends JpaRepository<Team, Long> {

    List<Team> findAllByTournament_TournamentId(Long tournamentId);

    Optional<Team> findByTournament_TournamentIdAndTeamId(Long tournamentId, Long teamId);

    // Mirrors the production unique key uq_team_tournament_name (case-sensitive, like the database).
    boolean existsByTournament_TournamentIdAndTeamNameAndTeamIdNot(Long tournamentId, String teamName, Long teamId);
}
