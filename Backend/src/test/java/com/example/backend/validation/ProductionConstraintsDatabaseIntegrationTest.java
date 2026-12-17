package com.example.backend.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import javax.sql.DataSource;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.example.backend.e2.service.VenueTravelTimeService;
import com.example.backend.e3.dto.MatchConfigurationRequest;
import com.example.backend.e3.dto.SchedulingConstraintsRequest;
import com.example.backend.e3.dto.StadiumRequest;
import com.example.backend.e3.dto.TeamRequest;
import com.example.backend.e3.dto.TournamentRequest;
import com.jayway.jsonpath.JsonPath;

/**
 * Runs the setup API against PostgreSQL carrying every constraint of the production (Neon) database.
 * The production-only constraints come from db/neon-production-constraints.sql and are applied only to a
 * database on this machine; against any other host the tests are skipped, so they can never alter Neon.
 */
@SpringBootTest
@AutoConfigureMockMvc(addFilters = false)
@WithMockUser(roles = "ADMIN")
@EnabledIfEnvironmentVariable(named = "DB_USERNAME", matches = ".+")
@EnabledIfEnvironmentVariable(named = "DB_PASSWORD", matches = ".+")
class ProductionConstraintsDatabaseIntegrationTest {

    private static final Pattern LOCAL_POSTGRES =
        Pattern.compile("^jdbc:postgresql://(localhost|127\\.0\\.0\\.1|\\[::1\\])(:\\d+)?/.*");
    private static final String MATCH = """
        {"matchFormat":"T20","oversPerInnings":20,"maxBowlerOvers":4,"powerplayOvers":6,
         "inningsBreakMinutes":15,"matchDurationMinutes":180,"minOversForDls":5,
         "pointsForWin":2,"pointsForTie":1,"pointsForLoss":0,"superOverEnabled":false}
        """;
    private static final String CONSTRAINTS = """
        {"minimumRecoveryMinutes":90,"maxMatchesPerTeamPerDay":2,"maxMatchesPerStadiumPerDay":3,
         "travelConstraintEnabled":true,"minimumTravelMinutes":35,"avoidGroundBlackouts":true,
         "avoidOfficialBlackouts":true,"nightToMorningRestriction":false,"reserveDayEnforced":false}
        """;
    // Wording only the database uses; a response containing it would be leaking SQL details.
    private static final String SQL_DETAILS = "(?is).*(violates|failing row|relation \\\"|constraint \\\"|duplicate key|ERROR:).*";
    private static boolean applied;

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;

    private final List<Long> created = new ArrayList<>();

    @BeforeEach
    void applyProductionConstraints() throws Exception {
        try (Connection connection = dataSource.getConnection()) {
            assumeTrue(LOCAL_POSTGRES.matcher(connection.getMetaData().getURL()).matches(),
                "Production constraints are applied only to a PostgreSQL database on this machine");
            if (!applied) {
                ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/neon-production-constraints.sql"));
                applied = true;
            }
        }
    }

    @AfterEach
    void removeTestData() {
        for (Long id : created) {
            jdbc.update("DELETE FROM availability WHERE team_id IN (SELECT team_id FROM team WHERE tournament_id = ?)"
                + " OR stadium_id IN (SELECT stadium_id FROM stadium WHERE tournament_id = ?)", id, id);
            jdbc.update("DELETE FROM venue_travel_time WHERE from_stadium_id IN"
                + " (SELECT stadium_id FROM stadium WHERE tournament_id = ?)", id);
            for (String table : List.of("match_configuration", "scheduling_constraints", "team", "stadium", "tournament")) {
                jdbc.update("DELETE FROM " + table + " WHERE tournament_id = ?", id);
            }
        }
    }

    @Test
    void localSchemaCarriesEveryProductionCheckAndUniqueConstraint() throws Exception {
        Set<String> local = Set.copyOf(jdbc.queryForList(
            "SELECT conname FROM pg_constraint WHERE connamespace = 'public'::regnamespace", String.class));
        List<String> missing = productionCheckAndUniqueNames().stream().filter(name -> !local.contains(name)).toList();
        assertEquals(List.of(), missing);
    }

    @Test
    void appRefusesEveryReachableViolationBeforeTheDatabase() throws Exception {
        // Tournament dates: NOT NULL and chk_tournament_dates.
        mvc.perform(post("/api/tournaments").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"No dates\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.fieldErrors[*].field", Matchers.contains("startDate", "endDate")));
        refused(post("/api/tournaments"), tournament("Backwards", "2026-12-10", "2026-12-01"), "endDate",
            TournamentRequest.DATE_ORDER);

        long cup = createTournament("Rules Cup");
        String base = "/api/tournaments/" + cup;
        // match_configuration: chk_powerplay_overs, chk_match_config_dls, _overs, _duration, _points.
        refused(put(base + "/match-configuration"), MATCH.replace("\"powerplayOvers\":6", "\"powerplayOvers\":0"),
            "powerplayOvers", MatchConfigurationRequest.POWERPLAY_MESSAGE);
        refused(put(base + "/match-configuration"), MATCH.replace("\"powerplayOvers\":6", "\"powerplayOvers\":21"),
            "powerplayOvers", MatchConfigurationRequest.POWERPLAY_LIMIT_MESSAGE);
        refused(put(base + "/match-configuration"), MATCH.replace("\"minOversForDls\":5", "\"minOversForDls\":0"),
            "minOversForDls", MatchConfigurationRequest.DLS_MESSAGE);
        refused(put(base + "/match-configuration"), MATCH.replace("\"maxBowlerOvers\":4", "\"maxBowlerOvers\":21"),
            "maxBowlerOvers", MatchConfigurationRequest.BOWLER_OVERS_MESSAGE);
        refused(put(base + "/match-configuration"), MATCH.replace("\"matchDurationMinutes\":180", "\"matchDurationMinutes\":0"),
            "matchDurationMinutes", "Match duration must be greater than zero.");
        refused(put(base + "/match-configuration"), MATCH.replace("\"pointsForWin\":2", "\"pointsForWin\":-1"),
            "pointsForWin", MatchConfigurationRequest.POINTS_MESSAGE);
        // scheduling_constraints: chk_scheduling_match_limits, _recovery, _travel.
        refused(put(base + "/scheduling-constraints"), CONSTRAINTS.replace("\"maxMatchesPerTeamPerDay\":2", "\"maxMatchesPerTeamPerDay\":0"),
            "maxMatchesPerTeamPerDay", "Maximum matches per team per day must be at least 1.");
        refused(put(base + "/scheduling-constraints"), CONSTRAINTS.replace("\"minimumRecoveryMinutes\":90", "\"minimumRecoveryMinutes\":-1"),
            "minimumRecoveryMinutes", SchedulingConstraintsRequest.RECOVERY);
        refused(put(base + "/scheduling-constraints"), CONSTRAINTS.replace("\"minimumTravelMinutes\":35", "\"minimumTravelMinutes\":-1"),
            "minimumTravelMinutes", SchedulingConstraintsRequest.TRAVEL);
        // team: chk_team_squad_size and uq_team_tournament_name; stadium: capacity, pitches, coordinates.
        refused(post(base + "/teams"), "{\"teamName\":\"Falcons\",\"squadSize\":-1}", "squadSize", TeamRequest.SQUAD_SIZE);
        long falcons = createTeam(cup, "Falcons");
        createTeam(cup, "Owls");
        mvc.perform(post(base + "/teams").contentType(MediaType.APPLICATION_JSON).content("{\"teamName\":\"Falcons\"}"))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.fieldErrors[0].field").value("teamName"))
            .andExpect(jsonPath("$.fieldErrors[0].message").value(TeamRequest.DUPLICATE_NAME));
        refused(put(base + "/teams/" + falcons), "{\"teamName\":\"Owls\"}", "teamName", TeamRequest.DUPLICATE_NAME);
        refused(post(base + "/stadiums"), "{\"name\":\"Ground\",\"capacity\":-1}", "capacity", StadiumRequest.CAPACITY);
        refused(post(base + "/stadiums"), "{\"name\":\"Ground\",\"latitude\":12.9}", "longitude", StadiumRequest.COORDINATES_PAIR);
        // venue_travel_time: chk_travel_different_stadiums, chk_travel_minutes.
        long main = createStadium(cup, "Main");
        long second = createStadium(cup, "Second");
        refused(put(base + "/venue-travel-times/" + main + "/" + main), "{\"travelMinutes\":30}", null,
            VenueTravelTimeService.SAME_STADIUM);
        refused(put(base + "/venue-travel-times/" + main + "/" + second), "{\"travelMinutes\":-1}", "travelMinutes",
            VenueTravelTimeService.NEGATIVE_MINUTES);
        // availability: chk_availability_time.
        refused(put(base + "/availability/teams/" + falcons),
            "{\"windows\":[{\"date\":\"2026-12-01\",\"startTime\":\"10:00\",\"endTime\":\"10:00\",\"status\":\"AVAILABLE\"}]}",
            "windows[0].endTime", "Availability on 2026-12-01 must end after it starts.");

        assertEquals(0, count("match_configuration", cup));
        assertEquals(0, count("scheduling_constraints", cup));
        assertEquals(2, count("team", cup));
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM venue_travel_time WHERE from_stadium_id = ?",
            Integer.class, main));
    }

    @Test
    void productionAcceptsTheBoundaryValuesTheAppAccepts() throws Exception {
        long cup = createTournament("Boundary Cup");
        String base = "/api/tournaments/" + cup;
        // Single-day tournament: end_date = start_date satisfies chk_tournament_dates.
        mvc.perform(post("/api/tournaments").contentType(MediaType.APPLICATION_JSON)
                .content(tournament("One Day", "2026-12-01", "2026-12-01")))
            .andExpect(status().isCreated())
            .andDo(result -> created.add(((Number) JsonPath.read(result.getResponse().getContentAsString(),
                "$.tournamentId")).longValue()));
        saved(put(base + "/match-configuration"), MATCH.replace("\"powerplayOvers\":6", "\"powerplayOvers\":null")
            .replace("\"minOversForDls\":5", "\"minOversForDls\":null").replace("\"inningsBreakMinutes\":15", "\"inningsBreakMinutes\":0")
            .replace("\"pointsForWin\":2", "\"pointsForWin\":0"));
        saved(put(base + "/match-configuration"), MATCH.replace("\"powerplayOvers\":6", "\"powerplayOvers\":20")
            .replace("\"minOversForDls\":5", "\"minOversForDls\":20").replace("\"maxBowlerOvers\":4", "\"maxBowlerOvers\":20"));
        saved(put(base + "/scheduling-constraints"), CONSTRAINTS.replace("\"minimumRecoveryMinutes\":90", "\"minimumRecoveryMinutes\":0")
            .replace("\"minimumTravelMinutes\":35", "\"minimumTravelMinutes\":0"));
        // A year of rest is a valid value; there is no business cap.
        saved(put(base + "/scheduling-constraints"), CONSTRAINTS.replace("\"minimumRecoveryMinutes\":90", "\"minimumRecoveryMinutes\":525600"));
        mvc.perform(post(base + "/stadiums").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Open Ground\",\"capacity\":0}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.numberOfPitches").doesNotExist());
        mvc.perform(post(base + "/teams").contentType(MediaType.APPLICATION_JSON).content("{\"teamName\":\"Kites\"}"))
            .andExpect(status().isCreated());
        // The same name is allowed in another tournament (uq_team_tournament_name is per tournament).
        long other = createTournament("Other Cup");
        createTeam(other, "Kites");
        long first = createStadium(cup, "First");
        long second = createStadium(cup, "Second");
        saved(put(base + "/venue-travel-times/" + first + "/" + second), "{\"travelMinutes\":0}");
    }

    @Test
    void databaseRejectionsGetTheSameFriendlyMessages() throws Exception {
        long cup = createTournament("Database Cup");
        String base = "/api/tournaments/" + cup;
        saved(put(base + "/match-configuration"), MATCH);
        saved(put(base + "/scheduling-constraints"), CONSTRAINTS);
        long falcons = createTeam(cup, "Falcons");
        createTeam(cup, "Owls");
        long main = createStadium(cup, "Main");
        long second = createStadium(cup, "Second");
        saved(put(base + "/venue-travel-times/" + main + "/" + second), "{\"travelMinutes\":30}");
        saved(put(base + "/availability/teams/" + falcons),
            "{\"windows\":[{\"date\":\"2026-12-01\",\"startTime\":\"08:00\",\"endTime\":\"20:00\",\"status\":\"AVAILABLE\"}]}");

        // Each change bypasses the application, as a bug or a direct edit would, and must still read well.
        String ofCup = " WHERE tournament_id = " + cup;
        Map<String, List<String>> cases = new LinkedHashMap<>();
        cases.put("UPDATE match_configuration SET powerplay_overs = 0" + ofCup, List.of("powerplayOvers",
            MatchConfigurationRequest.POWERPLAY_MESSAGE + " " + MatchConfigurationRequest.POWERPLAY_LIMIT_MESSAGE));
        cases.put("UPDATE match_configuration SET min_overs_for_dls = 0" + ofCup,
            List.of("minOversForDls", MatchConfigurationRequest.DLS_MESSAGE));
        cases.put("UPDATE match_configuration SET max_bowler_overs = 21" + ofCup, List.of("maxBowlerOvers",
            "Overs per innings and maximum overs per bowler must be greater than zero. "
                + MatchConfigurationRequest.BOWLER_OVERS_MESSAGE));
        cases.put("UPDATE match_configuration SET match_duration_minutes = 0" + ofCup, List.of("matchDurationMinutes",
            "Match duration must be greater than zero and the innings break cannot be negative."));
        cases.put("UPDATE match_configuration SET points_for_loss = -1" + ofCup,
            List.of("pointsForWin", MatchConfigurationRequest.POINTS_MESSAGE));
        cases.put("UPDATE scheduling_constraints SET max_matches_per_stadium_per_day = 0" + ofCup,
            List.of("maxMatchesPerTeamPerDay", SchedulingConstraintsRequest.DAILY_LIMITS));
        cases.put("UPDATE scheduling_constraints SET minimum_recovery_minutes = -1" + ofCup,
            List.of("minimumRecoveryMinutes", SchedulingConstraintsRequest.RECOVERY));
        cases.put("UPDATE scheduling_constraints SET travel_buffer_hours = -1" + ofCup,
            List.of("minimumTravelMinutes", SchedulingConstraintsRequest.TRAVEL));
        cases.put("UPDATE stadium SET capacity = -1 WHERE stadium_id = " + main, List.of("capacity", StadiumRequest.CAPACITY));
        cases.put("UPDATE stadium SET number_of_pitches = -1 WHERE stadium_id = " + main,
            List.of("numberOfPitches", StadiumRequest.PITCHES));
        cases.put("UPDATE stadium SET latitude = 12.9 WHERE stadium_id = " + main,
            List.of("latitude", StadiumRequest.COORDINATES_PAIR));
        cases.put("UPDATE team SET squad_size = -1 WHERE team_id = " + falcons, List.of("squadSize", TeamRequest.SQUAD_SIZE));
        cases.put("UPDATE team SET team_name = 'Owls' WHERE team_id = " + falcons,
            List.of("teamName", TeamRequest.DUPLICATE_NAME, "409"));
        cases.put("UPDATE tournament SET end_date = start_date - 1 WHERE tournament_id = " + cup,
            List.of("endDate", TournamentRequest.DATE_ORDER));
        cases.put("UPDATE venue_travel_time SET travel_minutes = -1 WHERE from_stadium_id = " + main,
            List.of("travelMinutes", VenueTravelTimeService.NEGATIVE_MINUTES));
        cases.put("UPDATE venue_travel_time SET to_stadium_id = from_stadium_id WHERE from_stadium_id = " + main,
            List.of("toStadiumId", VenueTravelTimeService.SAME_STADIUM));
        cases.put("UPDATE availability SET end_time = start_time WHERE team_id = " + falcons,
            List.of("", "Each availability window must end after it starts."));
        cases.put("UPDATE availability SET stadium_id = " + main + " WHERE team_id = " + falcons,
            List.of("", "Each availability window must belong to exactly one team, ground or official."));
        cases.put("INSERT INTO venue_travel_time (from_stadium_id, to_stadium_id, travel_minutes) VALUES ("
            + main + ", " + second + ", 5)", List.of("", "Travel times for this pair of stadiums were saved at the "
            + "same time by someone else. Reload and try again.", "409"));

        cases.forEach((sql, expected) -> {
            DataIntegrityViolationException rejection = assertThrows(DataIntegrityViolationException.class,
                () -> jdbc.update(sql), sql);
            ValidationResponses.Outcome outcome = ValidationResponses.databaseConflict(rejection, "fallback");
            assertEquals(expected.get(1), outcome.message(), sql);
            assertEquals(expected.size() > 2 ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST, outcome.status(), sql);
            assertEquals(expected.get(0).isEmpty() ? List.of() : List.of(Map.of("field", expected.get(0),
                "message", expected.get(1))), outcome.fieldErrors(), sql);
            assertFalse(outcome.message().matches(SQL_DETAILS), sql);
        });
    }

    static List<String> productionCheckAndUniqueNames() throws Exception {
        return new ClassPathResource("db/neon-check-and-unique-constraints.txt").getContentAsString(StandardCharsets.UTF_8)
            .lines().map(String::strip).filter(line -> !line.isEmpty() && !line.startsWith("#")).toList();
    }

    private void refused(MockHttpServletRequestBuilder request,
            String body, String field, String message) throws Exception {
        ResultActions result = mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().is4xxClientError());
        String response = result.andReturn().getResponse().getContentAsString();
        assertTrue(response.contains(message), response);
        if (field != null) {
            result.andExpect(jsonPath("$.fieldErrors[?(@.field == '" + field + "')].message", Matchers.hasItem(message)));
        }
        assertFalse(response.matches(SQL_DETAILS), response);
    }

    private void saved(MockHttpServletRequestBuilder request, String body) throws Exception {
        mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().is2xxSuccessful());
    }

    private long createTournament(String name) throws Exception {
        long id = create("/api/tournaments", tournament(name + " " + System.nanoTime(), "2026-12-01", "2026-12-10"),
            "$.tournamentId");
        created.add(id);
        return id;
    }

    private long createTeam(long tournamentId, String name) throws Exception {
        return create("/api/tournaments/" + tournamentId + "/teams", "{\"teamName\":\"" + name + "\"}", "$.teamId");
    }

    private long createStadium(long tournamentId, String name) throws Exception {
        return create("/api/tournaments/" + tournamentId + "/stadiums", "{\"name\":\"" + name + "\"}", "$.stadiumId");
    }

    private long create(String path, String body, String idPath) throws Exception {
        String response = mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(response, idPath)).longValue();
    }

    private int count(String table, long tournamentId) {
        return jdbc.queryForObject("SELECT count(*) FROM " + table + " WHERE tournament_id = ?", Integer.class, tournamentId);
    }

    private static String tournament(String name, String start, String end) {
        return "{\"name\":\"" + name + "\",\"startDate\":\"" + start + "\",\"endDate\":\"" + end + "\"}";
    }
}
