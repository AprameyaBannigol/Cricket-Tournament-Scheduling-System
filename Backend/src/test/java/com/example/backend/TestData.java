package com.example.backend;

import java.time.LocalDate;

import com.example.backend.e2.entity.Official;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.entity.Team;
import com.example.backend.e2.entity.Tournament;

// Builders and helpers shared by the tests. Entities are returned unsaved.
public final class TestData {

    private TestData() {
    }

    public static Tournament tournament(String name, LocalDate start, LocalDate end) {
        Tournament tournament = new Tournament();
        tournament.setName(name);
        tournament.setStartDate(start);
        tournament.setEndDate(end);
        return tournament;
    }

    public static Team team(Tournament tournament, String name) {
        Team team = new Team();
        team.setTournament(tournament);
        team.setTeamName(name);
        team.setStatus("ACTIVE");
        return team;
    }

    public static Stadium stadium(Tournament tournament, String name) {
        Stadium stadium = new Stadium();
        stadium.setTournament(tournament);
        stadium.setName(name);
        stadium.setAvailabilityStatus("AVAILABLE");
        return stadium;
    }

    // role may be null: an official without a role cannot be assigned to matches.
    public static Official official(Tournament tournament, String name, String role) {
        Official official = new Official();
        official.setTournament(tournament);
        official.setName(name);
        official.setRole(role);
        official.setStatus("ACTIVE");
        return official;
    }
}
