package com.example.backend.weather;

import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.example.backend.e2.entity.Fixture;
import com.example.backend.e2.entity.Match;
import com.example.backend.e2.entity.ScheduleVersion;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.entity.Team;
import com.example.backend.e2.entity.Tournament;
import com.example.backend.e2.repository.FixtureRepository;
import com.example.backend.e2.repository.MatchRepository;
import com.example.backend.e2.repository.ScheduleVersionRepository;
import com.example.backend.e2.repository.StadiumRepository;
import com.example.backend.e2.repository.TeamRepository;
import com.example.backend.e2.repository.TournamentRepository;
import com.example.backend.security.AppRole;
import com.example.backend.security.AppUser;
import com.example.backend.security.AppUserRepository;

// Runs with the real security filter chain; only the outbound weather provider is replaced.
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:weather;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "spring.jpa.show-sql=false",
    "spring.jpa.open-in-view=false"
})
@AutoConfigureMockMvc
class WeatherIntegrationTest {

    private static final LocalDate MATCH_DAY = LocalDate.of(2026, 12, 20);

    @Autowired private MockMvc mvc;
    @Autowired private TournamentRepository tournaments;
    @Autowired private TeamRepository teams;
    @Autowired private StadiumRepository stadiums;
    @Autowired private FixtureRepository fixtures;
    @Autowired private ScheduleVersionRepository versions;
    @Autowired private MatchRepository matches;
    @Autowired private AppUserRepository users;
    @MockitoBean private OpenMeteoForecastClient forecasts;

    private Tournament cup;
    private Stadium ground;

    @BeforeEach
    void seed() {
        cup = new Tournament();
        cup.setName("Weather cup");
        cup.setStartDate(MATCH_DAY);
        cup.setEndDate(MATCH_DAY.plusDays(2));
        cup = tournaments.save(cup);
        ground = new Stadium();
        ground.setTournament(cup);
        ground.setName("Belagavi Ground");
        ground.setLatitude(15.85);
        ground.setLongitude(74.5);
        ground = stadiums.save(ground);

        Fixture fixture = new Fixture();
        fixture.setTournament(cup);
        fixture.setTeam1(team("Falcons"));
        fixture.setTeam2(team("Owls"));
        fixture.setRoundNumber(1);
        fixture.setMatchNumber(1);
        fixture.setStatus("PENDING");
        fixture = fixtures.save(fixture);
        ScheduleVersion version = new ScheduleVersion();
        version.setTournament(cup);
        version.setVersionName("Weather version");
        version.setCreatedAt(LocalDateTime.now());
        version.setMatchCount(1);
        version = versions.save(version);
        Match match = new Match();
        match.setFixture(fixture);
        match.setScheduleVersion(version);
        match.setStadium(ground);
        match.setStartTime(MATCH_DAY.atTime(9, 30));
        match.setEndTime(MATCH_DAY.atTime(12, 30));
        match.setMatchStatus("SCHEDULED");
        matches.save(match);

        List<HourlyWeather> hours = new ArrayList<>();
        for (int hour = 0; hour < 24; hour++) {
            hours.add(new HourlyWeather(MATCH_DAY.atTime(hour, 0), 24.0 + hour / 4.0,
                hour >= 11 ? 75 : 10, hour >= 11 ? 2.5 : 0.0, 12.0, hour >= 11 ? 63 : 2));
        }
        when(forecasts.hourlyForecast(15.85, 74.5)).thenReturn(hours);
    }

    @Test
    void anyoneCanReadStadiumForecastForADay() throws Exception {
        mvc.perform(get(base() + "/stadiums/" + ground.getStadiumId() + "/weather").param("date", "2026-12-20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("AVAILABLE"))
            .andExpect(jsonPath("$.stadium").value("Belagavi Ground"))
            .andExpect(jsonPath("$.hours.length()").value(24))
            .andExpect(jsonPath("$.summary.rainRisk").value("HIGH"));
    }

    @Test
    void anyoneCanReadMatchForecastsForTheLatestSchedule() throws Exception {
        mvc.perform(get(base() + "/matches/weather"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].team1").value("Falcons"))
            .andExpect(jsonPath("$[0].status").value("AVAILABLE"))
            .andExpect(jsonPath("$[0].summary.maxPrecipitationProbability").value(75))
            .andExpect(jsonPath("$[0].summary.totalPrecipitationMm").value(5.0))
            .andExpect(jsonPath("$[0].summary.conditions").value("Rain"))
            .andExpect(jsonPath("$[0].summary.rainRisk").value("HIGH"));
    }

    // Guards the JSON contract read by Frontend/src/pages/LiveWeatherPage.jsx.
    @Test
    void matchForecastJsonHasEveryFieldTheFrontendReads() throws Exception {
        mvc.perform(get(base() + "/matches/weather"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].matchId").isNumber())
            .andExpect(jsonPath("$[0].team2").value("Owls"))
            .andExpect(jsonPath("$[0].stadium").value("Belagavi Ground"))
            .andExpect(jsonPath("$[0].startTime").value(org.hamcrest.Matchers.startsWith("2026-12-20T09:30")))
            .andExpect(jsonPath("$[0].endTime").value(org.hamcrest.Matchers.startsWith("2026-12-20T12:30")))
            .andExpect(jsonPath("$[0].message").isEmpty())
            .andExpect(jsonPath("$[0].summary.minTemperatureC").isNumber())
            .andExpect(jsonPath("$[0].summary.maxTemperatureC").isNumber())
            .andExpect(jsonPath("$[0].summary.maxWindSpeedKmh").value(12.0));
        mvc.perform(get(base() + "/stadiums"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].latitude").value(15.85))
            .andExpect(jsonPath("$[0].longitude").value(74.5));
    }

    @Test
    void invalidRequestsAreRejected() throws Exception {
        mvc.perform(get(base() + "/stadiums/" + ground.getStadiumId() + "/weather").param("date", "20-12-2026"))
            .andExpect(status().isBadRequest());
        mvc.perform(get(base() + "/stadiums/999999/weather")).andExpect(status().isNotFound());
        mvc.perform(get("/api/tournaments/999999/matches/weather")).andExpect(status().isNotFound());
    }

    @Test
    void stadiumCoordinatesAreValidatedAndSaved() throws Exception {
        // Sessions must belong to a real, enabled account (SessionAccountCheckFilter).
        if (!users.existsByEmailIgnoreCase("admin@example.org")) {
            users.save(new AppUser("admin@example.org", "{noop}unused", Set.of(AppRole.ADMIN)));
        }
        mvc.perform(post(base() + "/stadiums").with(csrf()).with(user("admin@example.org").roles("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Half located\",\"latitude\":15.85}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Provide both latitude and longitude, or neither"));
        mvc.perform(post(base() + "/stadiums").with(csrf()).with(user("admin@example.org").roles("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Off the map\",\"latitude\":95,\"longitude\":74.5}"))
            .andExpect(status().isBadRequest());
        mvc.perform(put(base() + "/stadiums/" + ground.getStadiumId()).with(csrf()).with(user("admin@example.org").roles("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Belagavi Ground\",\"latitude\":12.97,\"longitude\":77.59}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.latitude").value(12.97))
            .andExpect(jsonPath("$.longitude").value(77.59));
    }

    @Test
    void weatherEndpointsDoNotAllowWrites() throws Exception {
        mvc.perform(post(base() + "/matches/weather").with(csrf())).andExpect(status().isUnauthorized());
    }

    private Team team(String name) {
        Team team = new Team();
        team.setTournament(cup);
        team.setTeamName(name);
        team.setStatus("ACTIVE");
        return teams.save(team);
    }

    private String base() {
        return "/api/tournaments/" + cup.getTournamentId();
    }
}
