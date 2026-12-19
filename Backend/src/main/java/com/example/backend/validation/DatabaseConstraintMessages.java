package com.example.backend.validation;

import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import org.springframework.dao.DataIntegrityViolationException;

import com.example.backend.e2.service.VenueTravelTimeService;
import com.example.backend.e3.dto.MatchConfigurationRequest;
import com.example.backend.e3.dto.SchedulingConstraintsRequest;
import com.example.backend.e3.dto.StadiumRequest;
import com.example.backend.e3.dto.TeamRequest;
import com.example.backend.e3.dto.TournamentRequest;

/**
 * Last line of defence: request validation should stop bad values before the database, but if a database
 * constraint still rejects a change, this names the field and the fix instead of a generic error. Unknown
 * constraints get no message here, so callers keep their generic one; SQL text never reaches the response.
 */
public final class DatabaseConstraintMessages {

    /** A known constraint: the request field it guards (null if none) and what to tell people. */
    public record Known(String field, String message, boolean conflict) { }

    private static final String SAVED_TWICE = "%s for this %s were saved at the same time by someone else. Reload and try again.";
    private static final Known RESULT_SAVED_TWICE = new Known(null,
        "A result for this match was saved at the same time by someone else. Reload to see it.", true);
    // Rules the scheduler itself keeps; a violation means the generated schedule is wrong, not the user's input.
    private static final Known SCHEDULE_NOT_SAVED = new Known(null,
        "The generated schedule broke a database rule and was not saved. Generate it again; if this repeats, report it.", true);

    // Every CHECK and UNIQUE constraint in the production database that a request can reach.
    private static final Map<String, Known> KNOWN = Map.ofEntries(
        // match_configuration
        entry("chk_match_config_dls", "minOversForDls", MatchConfigurationRequest.DLS_MESSAGE),
        entry("chk_powerplay_overs", "powerplayOvers", MatchConfigurationRequest.POWERPLAY_MESSAGE
            + " " + MatchConfigurationRequest.POWERPLAY_LIMIT_MESSAGE),
        entry("chk_match_config_overs", "maxBowlerOvers", "Overs per innings and maximum overs per bowler must be "
            + "greater than zero. " + MatchConfigurationRequest.BOWLER_OVERS_MESSAGE),
        entry("chk_match_config_duration", "matchDurationMinutes",
            "Match duration must be greater than zero and the innings break cannot be negative."),
        entry("chk_match_config_points", "pointsForWin", MatchConfigurationRequest.POINTS_MESSAGE),
        Map.entry("uq_match_configuration_tournament",
            new Known(null, SAVED_TWICE.formatted("Match rules", "tournament"), true)),
        // scheduling_constraints
        entry("chk_scheduling_match_limits", "maxMatchesPerTeamPerDay", SchedulingConstraintsRequest.DAILY_LIMITS),
        entry("chk_scheduling_recovery", "minimumRecoveryMinutes", SchedulingConstraintsRequest.RECOVERY),
        entry("chk_scheduling_travel", "minimumTravelMinutes", SchedulingConstraintsRequest.TRAVEL),
        Map.entry("uq_scheduling_constraints_tournament",
            new Known(null, SAVED_TWICE.formatted("Scheduling constraints", "tournament"), true)),
        // venue_travel_time
        entry("chk_travel_minutes", "travelMinutes", VenueTravelTimeService.NEGATIVE_MINUTES),
        entry("chk_travel_different_stadiums", "toStadiumId", VenueTravelTimeService.SAME_STADIUM),
        Map.entry("uq_venue_travel_pair", new Known(null, SAVED_TWICE.formatted("Travel times", "pair of stadiums"), true)),
        // stadium, team, tournament
        entry("chk_stadium_capacity", "capacity", StadiumRequest.CAPACITY),
        entry("chk_stadium_pitches", "numberOfPitches", StadiumRequest.PITCHES),
        entry("ck_stadium_latitude_range", "latitude", StadiumRequest.LATITUDE_RANGE),
        entry("ck_stadium_longitude_range", "longitude", StadiumRequest.LONGITUDE_RANGE),
        entry("ck_stadium_coordinates_pair", "latitude", StadiumRequest.COORDINATES_PAIR),
        entry("chk_team_squad_size", "squadSize", TeamRequest.SQUAD_SIZE),
        Map.entry("uq_team_tournament_name", new Known("teamName", TeamRequest.DUPLICATE_NAME, true)),
        entry("chk_tournament_dates", "endDate", TournamentRequest.DATE_ORDER),
        // availability
        entry("chk_availability_time", null, "Each availability window must end after it starts."),
        entry("chk_availability_one_resource", null,
            "Each availability window must belong to exactly one team, ground or official."),
        // results
        entry("chk_match_result_scores", "team1Score", "Scores cannot be negative."),
        entry("chk_match_result_overs", "team1Overs", "Overs cannot be negative."),
        Map.entry("uq_match_result_fixture", RESULT_SAVED_TWICE),
        Map.entry("uq_match_result_match", RESULT_SAVED_TWICE),
        // schedules
        Map.entry("uq_schedule_version_name", new Known("versionName",
            "A saved schedule for this tournament already has this name. Choose a different name.", true)),
        Map.entry("uq_fixture_tournament_round_pair", new Known(null,
            "This schedule repeats a fixture that already exists. Generate the schedule again.", true)),
        Map.entry("chk_different_teams", SCHEDULE_NOT_SAVED),
        Map.entry("chk_match_pitch", SCHEDULE_NOT_SAVED),
        Map.entry("chk_match_time", SCHEDULE_NOT_SAVED),
        Map.entry("chk_schedule_version_match_count", SCHEDULE_NOT_SAVED),
        Map.entry("chk_conflict_severity", SCHEDULE_NOT_SAVED),
        Map.entry("uq_match_version_fixture", SCHEDULE_NOT_SAVED),
        Map.entry("uq_match_id_version", SCHEDULE_NOT_SAVED),
        // accounts
        Map.entry("app_user_email_key", new Known("email", "Email is already registered", true)));

    // Longest first, so a name that contains another known name is matched to itself.
    private static final List<String> NAMES = KNOWN.keySet().stream()
        .sorted(Comparator.comparingInt(String::length).reversed()).toList();

    private static Map.Entry<String, Known> entry(String constraint, String field, String message) {
        return Map.entry(constraint, new Known(field, message, false));
    }

    private DatabaseConstraintMessages() {
    }

    public static Optional<Known> describe(DataIntegrityViolationException exception) {
        return constraintName(exception).map(name -> KNOWN.get(name.toLowerCase(Locale.ROOT)));
    }

    /** The known constraint a violation names, from Hibernate or else the driver's message (never shown). */
    static Optional<String> constraintName(Throwable exception) {
        for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
            if (cause instanceof org.hibernate.exception.ConstraintViolationException violation
                    && violation.getConstraintName() != null) {
                String name = violation.getConstraintName().toLowerCase(Locale.ROOT);
                // Some databases report "schema.name" or add details after the name.
                Optional<String> known = NAMES.stream().filter(name::contains).findFirst();
                if (known.isPresent()) return known;
            }
            String text = cause.getMessage() == null ? "" : cause.getMessage().toLowerCase(Locale.ROOT);
            Optional<String> known = NAMES.stream().filter(text::contains).findFirst();
            if (known.isPresent()) return known;
        }
        return Optional.empty();
    }
}
