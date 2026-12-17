package com.example.backend.e2.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.CompleteSchedulingResult;
import com.example.backend.dto.CompleteSchedulingResult.Status;
import com.example.backend.e2.entity.Availability;
import com.example.backend.e2.entity.MatchConfiguration;
import com.example.backend.e2.entity.Official;
import com.example.backend.e2.entity.SchedulingConstraints;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.entity.Team;
import com.example.backend.e2.entity.Tournament;
import com.example.backend.e2.repository.AvailabilityRepository;
import com.example.backend.e2.repository.MatchConfigurationRepository;
import com.example.backend.e2.repository.OfficialRepository;
import com.example.backend.e2.repository.SchedulingConstraintsRepository;
import com.example.backend.e2.repository.StadiumRepository;
import com.example.backend.e2.repository.TeamRepository;
import com.example.backend.e2.repository.TournamentRepository;
import com.example.backend.TestData;

// Runs against a real PostgreSQL database. It seeds its own tournament inside the test
// transaction, which is rolled back afterwards, so it neither needs nor changes existing data.
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Transactional
@EnabledIfEnvironmentVariable(named = "DB_USERNAME", matches = ".+")
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class TournamentScheduleDatabaseIntegrationTest {

    private static final LocalDate FIRST_DAY = LocalDate.of(2026, 12, 1);
    private static final LocalDate LAST_DAY = LocalDate.of(2026, 12, 10);

    @Autowired private TournamentScheduleOrchestrationService orchestrationService;
    @Autowired private TournamentRepository tournaments;
    @Autowired private TeamRepository teams;
    @Autowired private StadiumRepository stadiums;
    @Autowired private OfficialRepository officials;
    @Autowired private MatchConfigurationRepository configurations;
    @Autowired private SchedulingConstraintsRepository constraints;
    @Autowired private AvailabilityRepository availability;
    @Autowired private TournamentScheduleApiService scheduleApi;
    @Autowired private jakarta.persistence.EntityManager entityManager;

    private Tournament tournament;

    @BeforeEach
    void seedIsolatedTournament() {
        tournament = TestData.tournament("Schedule database test " + UUID.randomUUID(), FIRST_DAY, LAST_DAY);
        tournament.setStatus("UPCOMING");
        tournaments.save(tournament);

        for (int number = 1; number <= 4; number++) {
            Team team = teams.save(TestData.team(tournament, "Team " + number));
            availableEveryDay(window -> window.setTeam(team), "09:00", "21:00");
        }

        Stadium stadium = stadiums.save(TestData.stadium(tournament, "Test ground"));
        availableEveryDay(window -> window.setStadium(stadium), "09:00", "12:30");
        availableEveryDay(window -> window.setStadium(stadium), "13:30", "17:00");

        for (String role : new String[] { "UMPIRE", "UMPIRE", "REFEREE" }) {
            Official official = officials.save(TestData.official(tournament, role + " " + UUID.randomUUID(), role));
            availableEveryDay(window -> window.setOfficial(official), "09:00", "21:00");
        }

        MatchConfiguration configuration = new MatchConfiguration();
        configuration.setTournament(tournament);
        configuration.setMatchFormat("T20");
        configuration.setOversPerInnings(20);
        configuration.setMaxBowlerOvers(4);
        configuration.setMatchDurationMinutes(210);
        configurations.save(configuration);

        SchedulingConstraints rules = new SchedulingConstraints();
        rules.setTournament(tournament);
        rules.setMinimumRecoveryMinutes(720);
        rules.setMaxMatchesPerTeamPerDay(1);
        rules.setMaxMatchesPerStadiumPerDay(2);
        rules.setTravelConstraintEnabled(false);
        constraints.save(rules);
    }

    @Test
    void seededTournamentProducesAValidatedSixMatchRoundRobinSchedule() {
        CompleteSchedulingResult result = orchestrationService.generateSchedule(tournament.getTournamentId());

        assertEquals(Status.SCHEDULE_GENERATED, result.status(), result.conflicts().toString());
        assertEquals(6, result.totalFixtures());
        assertEquals(6, result.scheduledMatches());
        assertTrue(result.conflicts().isEmpty());
        assertEquals(6, result.matches().stream()
            .map(match -> {
                long first = match.fixture().team1Id();
                long second = match.fixture().team2Id();
                return Math.min(first, second) + ":" + Math.max(first, second);
            })
            .collect(Collectors.toSet()).size());
        assertTrue(result.matches().stream().allMatch(match ->
            match.officialIds().size() == 3
                && new HashSet<>(match.officialIds()).size() == 3
                && Duration.between(match.startTime(), match.endTime())
                    .equals(Duration.ofMinutes(210))
                && !match.startTime().toLocalDate().isBefore(FIRST_DAY)
                && !match.endTime().toLocalDate().isAfter(LAST_DAY)));
        assertTrue(result.matches().stream()
            .collect(Collectors.groupingBy(match -> match.startTime().toLocalDate(), Collectors.counting()))
            .values().stream().allMatch(count -> count <= 2));
    }

    // Generates and saves a version through the same service the REST endpoint uses, and keeps the
    // number of SQL statements in check: on a remote database each one adds a network round trip.
    @Test
    void generatingAndSavingAVersionUsesABoundedNumberOfStatements() {
        entityManager.flush();
        entityManager.clear();
        org.hibernate.stat.Statistics statistics = entityManager.getEntityManagerFactory()
            .unwrap(org.hibernate.SessionFactory.class).getStatistics();
        statistics.clear();

        com.example.backend.e2.dto.SavedSchedule saved =
            scheduleApi.generateAndSave(tournament.getTournamentId(), "Database test version");
        entityManager.flush();
        long statements = statistics.getPrepareStatementCount();
        System.out.println("generateAndSave SQL statements: " + statements);

        assertEquals(6, saved.matches().size());
        assertTrue(saved.matches().stream().allMatch(match -> match.officials().size() == 3));
        assertTrue(statements <= STATEMENT_BUDGET, "Expected at most " + STATEMENT_BUDGET + " statements, got " + statements);
    }

    private static final long STATEMENT_BUDGET = 45;

    private void availableEveryDay(java.util.function.Consumer<Availability> owner, String start, String end) {
        for (LocalDate date = FIRST_DAY; !date.isAfter(LAST_DAY); date = date.plusDays(1)) {
            Availability window = new Availability();
            owner.accept(window);
            window.setAvailableDate(date);
            window.setStartTime(LocalTime.parse(start));
            window.setEndTime(LocalTime.parse(end));
            window.setAvailabilityStatus("AVAILABLE");
            availability.save(window);
        }
    }
}
