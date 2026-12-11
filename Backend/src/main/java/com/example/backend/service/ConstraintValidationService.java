package com.example.backend.service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Service;

import com.example.backend.dto.AvailabilityDTO;
import com.example.backend.dto.MatchFixture;
import com.example.backend.dto.OfficialDTO;
import com.example.backend.dto.ScheduledMatchDTO;
import com.example.backend.dto.SchedulingConflictDTO;
import com.example.backend.dto.SchedulingConstraintsDTO;
import com.example.backend.dto.SchedulingTeamDTO;
import com.example.backend.dto.StadiumDTO;
import com.example.backend.dto.TournamentSchedulingInputDTO;
import com.example.backend.dto.VenueTravelTimeDTO;

@Service
public class ConstraintValidationService {

    // Returns every problem found so organizers can fix the whole setup in one go.
    public List<SchedulingConflictDTO> validateInput(TournamentSchedulingInputDTO input) {
        if (input == null) {
            return List.of(invalid("Request body is required"));
        }
        List<SchedulingConflictDTO> errors = new ArrayList<>();
        validateTournament(input, errors);
        validateTeams(input.teams(), errors);
        Set<Long> stadiumIds = validateStadiums(input.stadiums(), errors);
        validateOfficials(input.officials(), input.officialsRequiredPerMatch(), errors);
        validateConstraints(input.constraints(), stadiumIds, errors);
        validateRoundsExist(input, errors);
        return List.copyOf(errors);
    }

    private void validateTournament(
            TournamentSchedulingInputDTO input, List<SchedulingConflictDTO> errors) {
        if (input.tournamentId() == null || input.tournamentId() <= 0) {
            errors.add(invalid("Tournament ID must be positive"));
        }
        if (input.tournamentName() == null || input.tournamentName().isBlank()) {
            errors.add(invalid("Tournament name is required"));
        }
        if (input.startDate() == null || input.endDate() == null
                || input.startDate().isAfter(input.endDate())) {
            errors.add(invalid("A valid tournament date range is required"));
        }
        if (input.timeZone() == null) {
            errors.add(invalid("Tournament time zone is required"));
        }
        if (input.matchDurationMinutes() == null || input.matchDurationMinutes() <= 0) {
            errors.add(invalid("Match duration must be positive"));
        }
        if (input.bufferMinutes() == null || input.bufferMinutes() < 0) {
            errors.add(invalid("Buffer minutes must not be negative"));
        }
        if (input.officialsRequiredPerMatch() == null || input.officialsRequiredPerMatch() <= 0) {
            errors.add(invalid("At least one official is required per match"));
        }
        if (input.availableTimeSlots() == null || input.availableTimeSlots().isEmpty()
                || input.availableTimeSlots().stream().anyMatch(Objects::isNull)
                || hasDuplicates(input.availableTimeSlots())) {
            errors.add(invalid("Available time slots must be nonempty, non-null, and unique"));
        }
    }

    private void validateTeams(List<SchedulingTeamDTO> teams, List<SchedulingConflictDTO> errors) {
        if (teams == null || teams.size() < 2) {
            errors.add(invalid("At least two teams are required"));
            return;
        }
        Set<Long> teamIds = new HashSet<>();
        for (SchedulingTeamDTO team : teams) {
            if (team == null || !hasIdAndName(team.id(), team.name())) {
                errors.add(invalid("Each team requires a positive ID and nonblank name"));
                continue;
            }
            if (!teamIds.add(team.id())) {
                errors.add(invalid("Team IDs must be unique"));
            }
            validateAvailability(team.availability(), "Team " + team.id(), errors);
        }
    }

    // Returns the stadium IDs because travel times may only refer to stadiums in this tournament.
    private Set<Long> validateStadiums(
            List<StadiumDTO> stadiums, List<SchedulingConflictDTO> errors) {
        Set<Long> stadiumIds = new HashSet<>();
        if (stadiums == null || stadiums.isEmpty()) {
            errors.add(invalid("At least one stadium is required"));
            return stadiumIds;
        }
        for (StadiumDTO stadium : stadiums) {
            if (stadium == null || !hasIdAndName(stadium.id(), stadium.name())) {
                errors.add(invalid("Each stadium requires a positive ID and nonblank name"));
                continue;
            }
            if (!stadiumIds.add(stadium.id())) {
                errors.add(invalid("Stadium IDs must be unique"));
            }
            validateAvailability(stadium.availability(), "Stadium " + stadium.id(), errors);
            if (!allPositive(stadium.supportedMatchDurationsMinutes())) {
                errors.add(invalid("Each stadium must list positive supported match durations"));
            }
        }
        return stadiumIds;
    }

    private void validateOfficials(
            List<OfficialDTO> officials,
            Integer requiredPerMatch,
            List<SchedulingConflictDTO> errors) {
        if (officials == null || officials.isEmpty()) {
            errors.add(invalid("At least one official is required"));
            return;
        }
        if (requiredPerMatch != null && officials.size() < requiredPerMatch) {
            errors.add(invalid("At least " + requiredPerMatch
                + " eligible officials are required per match"));
        }
        Set<Long> officialIds = new HashSet<>();
        for (OfficialDTO official : officials) {
            if (official == null || !hasIdAndName(official.id(), official.name())) {
                errors.add(invalid("Each official requires a positive ID and nonblank name"));
                continue;
            }
            if (!officialIds.add(official.id())) {
                errors.add(invalid("Official IDs must be unique"));
            }
            validateAvailability(official.availability(), "Official " + official.id(), errors);
            if (!allPositive(official.eligibleRounds()) || hasDuplicates(official.eligibleRounds())) {
                errors.add(invalid("Each official must list unique positive eligible round numbers"));
            }
        }
    }

    private void validateRoundsExist(
            TournamentSchedulingInputDTO input, List<SchedulingConflictDTO> errors) {
        if (input.teams() == null || input.teams().size() < 2 || input.officials() == null) {
            return;
        }
        int roundCount = FixtureGenerationService.roundCount(input.teams().size());
        for (OfficialDTO official : input.officials()) {
            if (official != null && official.eligibleRounds() != null
                    && official.eligibleRounds().stream()
                        .anyMatch(round -> round != null && round > roundCount)) {
                errors.add(invalid("Official eligibility includes a round outside this tournament"));
            }
        }
    }

    // Checks the finished schedule without relying on the decisions made by the search.
    public List<String> validateSchedule(
            TournamentSchedulingInputDTO input,
            List<MatchFixture> fixtures,
            List<ScheduledMatchDTO> schedule) {
        List<String> errors = new ArrayList<>();
        if (schedule.size() != fixtures.size()) {
            errors.add("Scheduled match count does not equal generated fixture count");
        }
        Map<Integer, MatchFixture> fixtureByNumber = new HashMap<>();
        for (MatchFixture fixture : fixtures) {
            if (fixtureByNumber.put(fixture.matchNumber(), fixture) != null) {
                errors.add("Generated fixture match numbers are not unique");
            }
        }

        Map<Long, SchedulingTeamDTO> teams = new HashMap<>();
        input.teams().forEach(team -> teams.put(team.id(), team));
        Map<Long, StadiumDTO> stadiums = new HashMap<>();
        input.stadiums().forEach(stadium -> stadiums.put(stadium.id(), stadium));
        Map<Long, OfficialDTO> officials = new HashMap<>();
        input.officials().forEach(official -> officials.put(official.id(), official));

        Set<Integer> scheduledNumbers = new HashSet<>();
        for (ScheduledMatchDTO match : schedule) {
            MatchFixture fixture = match.fixture();
            if (fixture == null || !scheduledNumbers.add(fixture.matchNumber())
                    || !fixture.equals(fixtureByNumber.get(fixture.matchNumber()))) {
                errors.add("A generated fixture is missing, duplicated, or changed");
                continue;
            }
            String label = "Match " + fixture.matchNumber();
            if (!hasValidDuration(input, match)) {
                errors.add(label + " has an invalid duration");
                continue;
            }
            if (!isWithinTournamentSlots(input, match)) {
                errors.add(label + " is outside the tournament date range or configured time slots");
            }
            if (!isTeamAvailable(teams.get(fixture.team1Id()), match)
                    || !isTeamAvailable(teams.get(fixture.team2Id()), match)) {
                errors.add(label + " violates team availability");
            }
            if (!isStadiumSuitable(input, stadiums.get(match.stadiumId()), match)) {
                errors.add(label + " violates stadium eligibility or availability");
            }
            validateAssignedOfficials(input, officials, match, errors);
        }

        if (scheduledNumbers.size() != fixtures.size()) {
            errors.add("Not every generated fixture is scheduled exactly once");
        }
        validateResourceConflicts(input, schedule, errors);
        return List.copyOf(errors);
    }

    private boolean hasValidDuration(TournamentSchedulingInputDTO input, ScheduledMatchDTO match) {
        return match.startTime() != null && match.endTime() != null
            && match.endTime().equals(match.startTime().plusMinutes(input.matchDurationMinutes()))
            && SchedulingRules.hasFixedUtcOffset(
                input.timeZone(), match.startTime(), match.endTime());
    }

    private boolean isWithinTournamentSlots(
            TournamentSchedulingInputDTO input, ScheduledMatchDTO match) {
        return !match.startTime().toLocalDate().isBefore(input.startDate())
            && !match.endTime().toLocalDate().isAfter(input.endDate())
            && input.availableTimeSlots().contains(match.startTime().toLocalTime());
    }

    private boolean isTeamAvailable(SchedulingTeamDTO team, ScheduledMatchDTO match) {
        return team != null && SchedulingRules.isAvailable(
            team.availability(), match.startTime(), match.endTime());
    }

    private boolean isStadiumSuitable(
            TournamentSchedulingInputDTO input, StadiumDTO stadium, ScheduledMatchDTO match) {
        LocalDateTime venueEnd = match.endTime().plusMinutes(input.bufferMinutes());
        return stadium != null && stadium.name().equals(match.stadiumName())
            && stadium.supportedMatchDurationsMinutes().contains(input.matchDurationMinutes())
            && SchedulingRules.hasFixedUtcOffset(input.timeZone(), match.startTime(), venueEnd)
            && SchedulingRules.isAvailable(stadium.availability(), match.startTime(), venueEnd);
    }

    private void validateAssignedOfficials(
            TournamentSchedulingInputDTO input,
            Map<Long, OfficialDTO> officials,
            ScheduledMatchDTO match,
            List<String> errors) {
        String label = "Match " + match.fixture().matchNumber();
        if (match.officialIds() == null
                || match.officialIds().size() != input.officialsRequiredPerMatch()
                || hasDuplicates(match.officialIds())) {
            errors.add(label + " does not have the required distinct officials");
            return;
        }
        for (Long officialId : match.officialIds()) {
            OfficialDTO official = officials.get(officialId);
            if (official == null || !official.eligibleRounds().contains(match.fixture().round())
                    || !SchedulingRules.isAvailable(
                        official.availability(), match.startTime(), match.endTime())) {
                errors.add(label + " violates official eligibility or availability");
            }
        }
    }

    // Validates recovery settings and all directed stadium travel-time entries.
    private void validateConstraints(
            SchedulingConstraintsDTO constraints,
            Set<Long> stadiumIds,
            List<SchedulingConflictDTO> errors) {
        if (constraints == null) {
            errors.add(invalid("Scheduling constraints are required"));
            return;
        }
        if (constraints.minimumRecoveryMinutes() == null
                || constraints.minimumRecoveryMinutes() < 0) {
            errors.add(invalid("Minimum recovery minutes must be provided and nonnegative"));
        }
        if (constraints.travelConstraintEnabled() == null) {
            errors.add(invalid("Travel constraint setting is required"));
        }
        if (constraints.minimumTravelMinutes() != null
                && constraints.minimumTravelMinutes() < 0) {
            errors.add(invalid("Minimum travel minutes must not be negative"));
        }
        if (constraints.venueTravelTimes() == null) {
            errors.add(invalid("Venue travel-time data is required"));
            return;
        }
        if (Boolean.TRUE.equals(constraints.travelConstraintEnabled())
                && constraints.minimumTravelMinutes() == null) {
            errors.add(invalid(
                "Minimum travel minutes are required when travel constraints are enabled"));
        }

        Set<String> pairs = new HashSet<>();
        for (VenueTravelTimeDTO travel : constraints.venueTravelTimes()) {
            if (travel == null || travel.fromStadiumId() == null || travel.toStadiumId() == null
                    || travel.travelMinutes() == null || travel.travelMinutes() < 0
                    || travel.fromStadiumId().equals(travel.toStadiumId())
                    || !stadiumIds.contains(travel.fromStadiumId())
                    || !stadiumIds.contains(travel.toStadiumId())) {
                errors.add(invalid("Invalid venue travel-time entry"));
                continue;
            }
            String key = travel.fromStadiumId() + ":" + travel.toStadiumId();
            if (!pairs.add(key)) {
                errors.add(invalid("Venue travel-time pairs must be unique"));
            }
        }
        if (Boolean.TRUE.equals(constraints.travelConstraintEnabled())) {
            for (Long from : stadiumIds) {
                for (Long to : stadiumIds) {
                    if (!from.equals(to) && !pairs.contains(from + ":" + to)) {
                        errors.add(invalid(
                            "Travel constraints require travel times for every directed stadium pair"));
                        return;
                    }
                }
            }
        }
    }

    // Requires explicit, well-formed availability windows for each scheduling resource.
    private void validateAvailability(
            List<AvailabilityDTO> availability,
            String resource,
            List<SchedulingConflictDTO> errors) {
        if (availability == null || availability.isEmpty()) {
            errors.add(invalid(resource + " must provide explicit availability"));
            return;
        }
        for (AvailabilityDTO window : availability) {
            if (window == null || window.date() == null || window.startTime() == null
                    || window.endTime() == null || !window.startTime().isBefore(window.endTime())) {
                errors.add(invalid(resource + " has an invalid availability window"));
            }
        }
    }

    // Compares each pair of matches for double bookings and for short recovery or travel gaps.
    private void validateResourceConflicts(
            TournamentSchedulingInputDTO input,
            List<ScheduledMatchDTO> schedule,
            List<String> errors) {
        List<ScheduledMatchDTO> matches = schedule.stream()
            .filter(match -> match.fixture() != null
                && match.startTime() != null && match.endTime() != null)
            .toList();
        for (int i = 0; i < matches.size(); i++) {
            for (int j = i + 1; j < matches.size(); j++) {
                ScheduledMatchDTO first = matches.get(i);
                ScheduledMatchDTO second = matches.get(j);
                boolean overlap = SchedulingRules.overlaps(input.timeZone(),
                    first.startTime(), first.endTime(), second.startTime(), second.endTime());
                if (isSameStadiumDoubleBooked(input, first, second)) {
                    errors.add("Stadium is double-booked");
                }
                if (overlap && shareOfficial(first, second)) {
                    errors.add("An official is assigned to overlapping matches");
                }
                if (SchedulingRules.shareTeam(first.fixture(), second.fixture())) {
                    validateTeamGap(input, first, second, errors);
                    if (overlap) {
                        errors.add("A team is assigned to overlapping matches");
                    }
                }
            }
        }
    }

    private boolean isSameStadiumDoubleBooked(
            TournamentSchedulingInputDTO input, ScheduledMatchDTO first, ScheduledMatchDTO second) {
        return first.stadiumId() != null && first.stadiumId().equals(second.stadiumId())
            && SchedulingRules.overlaps(input.timeZone(),
                first.startTime(), first.endTime().plusMinutes(input.bufferMinutes()),
                second.startTime(), second.endTime().plusMinutes(input.bufferMinutes()));
    }

    private boolean shareOfficial(ScheduledMatchDTO first, ScheduledMatchDTO second) {
        return first.officialIds() != null && second.officialIds() != null
            && first.officialIds().stream().anyMatch(second.officialIds()::contains);
    }

    // Match numbers do not follow playing order, so find which match the team plays first.
    private void validateTeamGap(
            TournamentSchedulingInputDTO input,
            ScheduledMatchDTO first,
            ScheduledMatchDTO second,
            List<String> errors) {
        ScheduledMatchDTO earlier = first.startTime().isAfter(second.startTime()) ? second : first;
        ScheduledMatchDTO later = earlier == first ? second : first;
        SchedulingConstraintsDTO constraints = input.constraints();
        long gap = SchedulingRules.gapMinutes(
            input.timeZone(), earlier.endTime(), later.startTime());
        if (gap < constraints.minimumRecoveryMinutes()) {
            errors.add("A team does not receive its configured minimum recovery");
        }
        if (constraints.travelConstraintEnabled()
                && earlier.stadiumId() != null && later.stadiumId() != null
                && !earlier.stadiumId().equals(later.stadiumId())
                && gap < SchedulingRules.requiredTravelMinutes(
                    constraints, earlier.stadiumId(), later.stadiumId())) {
            errors.add("A team does not have sufficient travel time between venues");
        }
    }

    private static boolean hasIdAndName(Long id, String name) {
        return id != null && id > 0 && name != null && !name.isBlank();
    }

    private static boolean allPositive(List<Integer> values) {
        return values != null && !values.isEmpty()
            && values.stream().allMatch(value -> value != null && value > 0);
    }

    private static boolean hasDuplicates(List<?> values) {
        return new HashSet<>(values).size() != values.size();
    }

    private static SchedulingConflictDTO invalid(String message) {
        return new SchedulingConflictDTO("INVALID_INPUT", message, null, null);
    }
}
