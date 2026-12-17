package com.example.backend;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import com.example.backend.e2.entity.Official;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.entity.Team;
import com.example.backend.e2.entity.Tournament;
import com.example.backend.security.AppRole;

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
        stadium.setFloodlights(false); // NOT NULL in production, as the API's default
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

    // Empties every tournament table, children first. Accounts are left to the caller.
    public static void clearTournamentData(JdbcTemplate jdbc) {
        for (String table : new String[] { "organizer_tournament_assignment", "team_manager_assignment",
                "match_result", "match_official", "scheduling_conflict", "\"match\"", "schedule_version", "fixture",
                "availability", "venue_travel_time", "official", "stadium", "team", "match_configuration",
                "scheduling_constraints", "tournament" }) {
            jdbc.update("delete from " + table);
        }
    }

    // Signs in through the real login endpoint and returns the new session.
    public static MockHttpSession login(MockMvc mvc, String email, String password, AppRole role) throws Exception {
        return (MockHttpSession) mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password
                    + "\",\"selectedRole\":\"" + role.name() + "\"}"))
            .andExpect(status().isOk()).andReturn().getRequest().getSession(false);
    }
}
