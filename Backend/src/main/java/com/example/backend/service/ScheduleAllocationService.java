package com.example.backend.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.example.backend.dto.CompleteSchedulingResult;
import com.example.backend.dto.CompleteSchedulingResult.Status;
import com.example.backend.dto.MatchFixture;
import com.example.backend.dto.OfficialDTO;
import com.example.backend.dto.ScheduledMatchDTO;
import com.example.backend.dto.SchedulingConflictDTO;
import com.example.backend.dto.SchedulingTeamDTO;
import com.example.backend.dto.StadiumDTO;
import com.example.backend.dto.TeamDTO;
import com.example.backend.dto.TournamentInputDTO;
import com.example.backend.dto.TournamentSchedulingInputDTO;

@Service
public class ScheduleAllocationService {

    private static final List<String> PASSED_CHECKS = List.of(
        "Every generated fixture is scheduled exactly once.",
        "Team availability, overlap, recovery, and configured travel constraints passed.",
        "Stadium availability, duration, buffer, and overlap constraints passed.",
        "Official availability, eligibility, and overlap constraints passed."
    );

    private final FixtureGenerationService fixtureGenerationService;
    private final ConstraintValidationService validationService;
    private final SchedulingSearchProperties searchLimits;

    public ScheduleAllocationService(
            FixtureGenerationService fixtureGenerationService,
            ConstraintValidationService validationService,
            SchedulingSearchProperties searchLimits) {
        this.fixtureGenerationService = fixtureGenerationService;
        this.validationService = validationService;
        this.searchLimits = searchLimits;
    }

    // Lists candidates for each fixture, searches for a clash-free choice, then rechecks the result.
    public CompleteSchedulingResult generateSchedule(TournamentSchedulingInputDTO input) {
        long startNanos = System.nanoTime();
        List<SchedulingConflictDTO> inputErrors = findInputErrors(input);
        if (!inputErrors.isEmpty()) {
            return new CompleteSchedulingResult(input == null ? null : input.tournamentId(),
                Status.INVALID_INPUT, 0, 0, List.of(), 0, 0, 0,
                elapsedMillis(startNanos), List.of(), inputErrors);
        }

        Search search = new Search(input, generateFixtures(input), startNanos);
        List<SchedulingConflictDTO> candidateProblems = search.prepareCandidates();
        if (!candidateProblems.isEmpty()) {
            return search.failure(candidateProblems);
        }
        if (!search.solve()) {
            return search.failure(List.of(search.limitReached
                ? conflict("SEARCH_LIMIT_REACHED",
                    "A configured search limit was reached before a complete schedule was found")
                : conflict("SEARCH_EXHAUSTED",
                    "The complete candidate search space was exhausted without a feasible schedule")));
        }

        List<ScheduledMatchDTO> schedule = search.scheduledMatches();
        List<String> validationErrors =
            validationService.validateSchedule(input, search.fixtures, schedule);
        if (!validationErrors.isEmpty()) {
            return search.failure(validationErrors.stream()
                .map(message -> conflict("FINAL_VALIDATION_FAILED", message))
                .toList());
        }
        return search.result(Status.SCHEDULE_GENERATED, schedule, PASSED_CHECKS, List.of());
    }

    // Runs the same checks as generation but stops before searching for a schedule.
    public List<SchedulingConflictDTO> checkReadiness(TournamentSchedulingInputDTO input) {
        long startNanos = System.nanoTime();
        List<SchedulingConflictDTO> inputErrors = findInputErrors(input);
        if (!inputErrors.isEmpty()) {
            return inputErrors;
        }
        return new Search(input, generateFixtures(input), startNanos).prepareCandidates();
    }

    private List<SchedulingConflictDTO> findInputErrors(TournamentSchedulingInputDTO input) {
        List<SchedulingConflictDTO> errors = validationService.validateInput(input);
        if (errors.isEmpty() && !searchLimits.areAllPositive()) {
            return List.of(conflict("INVALID_SEARCH_LIMITS",
                "Configured scheduling search limits must be positive"));
        }
        return errors;
    }

    private List<MatchFixture> generateFixtures(TournamentSchedulingInputDTO input) {
        List<TeamDTO> teams = input.teams().stream()
            .map(team -> new TeamDTO(team.id(), team.name()))
            .toList();
        return fixtureGenerationService
            .generateFixtures(new TournamentInputDTO(input.tournamentId(), teams))
            .fixtures();
    }

    private static SchedulingConflictDTO conflict(String code, String message) {
        return new SchedulingConflictDTO(code, message, null, null);
    }

    private static long elapsedMillis(long startNanos) {
        return Duration.ofNanos(System.nanoTime() - startNanos).toMillis();
    }

    // State of one scheduling attempt: the options per fixture and the choices made so far.
    private final class Search {

        private final TournamentSchedulingInputDTO input;
        private final List<MatchFixture> fixtures;
        private final long startNanos;
        private final List<StadiumDTO> stadiums;
        private final List<OfficialDTO> officials;
        private final Map<Long, SchedulingTeamDTO> teams = new HashMap<>();
        private final Map<Integer, List<Candidate>> candidates = new HashMap<>();
        private final Map<Integer, Candidate> assigned = new HashMap<>();
        private final Map<Long, Integer> stadiumCandidateCounts = new HashMap<>();
        private final Map<Long, Integer> officialCandidateCounts = new HashMap<>();
        private long nodes;
        private long backtracks;
        private long candidateAssignments;
        private long generatedCandidates;
        private boolean limitReached;

        Search(TournamentSchedulingInputDTO input, List<MatchFixture> fixtures, long startNanos) {
            this.input = input;
            this.fixtures = fixtures;
            this.startNanos = startNanos;
            stadiums = input.stadiums().stream()
                .sorted(Comparator.comparing(StadiumDTO::id)).toList();
            officials = input.officials().stream()
                .sorted(Comparator.comparing(OfficialDTO::id)).toList();
            input.teams().forEach(team -> teams.put(team.id(), team));
        }

        // Returns the reason the search cannot start, or an empty list when every fixture has an option.
        private List<SchedulingConflictDTO> prepareCandidates() {
            generateCandidates();
            if (limitReached) {
                return List.of(conflict("SEARCH_LIMIT_REACHED",
                    "A configured search limit was reached during candidate generation"));
            }
            for (MatchFixture fixture : fixtures) {
                if (candidates.get(fixture.matchNumber()).isEmpty()) {
                    return List.of(new SchedulingConflictDTO("NO_CANDIDATES",
                        "No candidate satisfies overlapping team, stadium and official availability for match "
                            + fixture.matchNumber(),
                        fixture.round(), fixture.matchNumber()));
                }
            }
            return List.of();
        }

        private void generateCandidates() {
            List<LocalTime> slots = input.availableTimeSlots().stream().sorted().toList();
            for (MatchFixture fixture : fixtures) {
                List<Candidate> options = new ArrayList<>();
                for (LocalDate date = input.startDate(); !date.isAfter(input.endDate());
                        date = date.plusDays(1)) {
                    for (LocalTime slot : slots) {
                        addCandidatesAt(fixture, date.atTime(slot), options);
                        if (limitReached) {
                            return;
                        }
                    }
                }
                candidates.put(fixture.matchNumber(), options);
                countResourceOptions(options);
            }
        }

        // Adds every stadium and official combination that can host the fixture at this start time.
        private void addCandidatesAt(
                MatchFixture fixture, LocalDateTime start, List<Candidate> options) {
            LocalDateTime end = start.plusMinutes(input.matchDurationMinutes());
            if (timeLimitReached() || !teamsCanPlay(fixture, start, end)) {
                return;
            }
            List<Long> eligibleOfficials = officials.stream()
                .filter(official -> official.eligibleRounds().contains(fixture.round())
                    && SchedulingRules.isAvailable(official.availability(), start, end))
                .map(OfficialDTO::id)
                .toList();
            for (StadiumDTO stadium : stadiums) {
                if (timeLimitReached()) {
                    return;
                }
                if (stadiumCanHost(stadium, start, end)) {
                    addOfficialCombinations(new Candidate(fixture, start, end, stadium, List.of()),
                        eligibleOfficials, 0, new ArrayList<>(), options);
                }
            }
        }

        private boolean teamsCanPlay(MatchFixture fixture, LocalDateTime start, LocalDateTime end) {
            return end.toLocalDate().equals(start.toLocalDate())
                && SchedulingRules.hasFixedUtcOffset(input.timeZone(), start, end)
                && SchedulingRules.isAvailable(
                    teams.get(fixture.team1Id()).availability(), start, end)
                && SchedulingRules.isAvailable(
                    teams.get(fixture.team2Id()).availability(), start, end);
        }

        private boolean stadiumCanHost(StadiumDTO stadium, LocalDateTime start, LocalDateTime end) {
            LocalDateTime venueEnd = end.plusMinutes(input.bufferMinutes());
            return stadium.supportedMatchDurationsMinutes().contains(input.matchDurationMinutes())
                && SchedulingRules.hasFixedUtcOffset(input.timeZone(), start, venueEnd)
                && SchedulingRules.isAvailable(stadium.availability(), start, venueEnd);
        }

        // Recursively picks the required number of officials, so each combination is added once.
        private void addOfficialCombinations(
                Candidate slot,
                List<Long> eligible,
                int nextIndex,
                List<Long> selected,
                List<Candidate> options) {
            int stillNeeded = input.officialsRequiredPerMatch() - selected.size();
            if (stillNeeded == 0) {
                if (generatedCandidates >= searchLimits.getMaximumGeneratedCandidates()) {
                    limitReached = true;
                    return;
                }
                options.add(slot.withOfficials(selected));
                generatedCandidates++;
                return;
            }
            for (int i = nextIndex; i <= eligible.size() - stillNeeded && !limitReached; i++) {
                selected.add(eligible.get(i));
                addOfficialCombinations(slot, eligible, i + 1, selected, options);
                selected.removeLast();
            }
        }

        private void countResourceOptions(List<Candidate> options) {
            for (Candidate candidate : options) {
                stadiumCandidateCounts.merge(candidate.stadium.id(), 1, Integer::sum);
                for (Long officialId : candidate.officialIds) {
                    officialCandidateCounts.merge(officialId, 1, Integer::sum);
                }
            }
        }

        // Assigns one fixture per call and undoes the assignment when the remaining fixtures cannot fit.
        private boolean solve() {
            if (timeLimitReached()) {
                return false;
            }
            if (assigned.size() == fixtures.size()) {
                return true;
            }
            if (nodes >= searchLimits.getMaximumSearchNodes()) {
                limitReached = true;
                return false;
            }
            nodes++;

            List<Candidate> options = new ArrayList<>(optionsForMostConstrainedFixture());
            options.sort(candidateOrder());
            for (Candidate candidate : options) {
                if (timeLimitReached()) {
                    return false;
                }
                if (candidateAssignments >= searchLimits.getMaximumCandidateAssignments()) {
                    limitReached = true;
                    return false;
                }
                candidateAssignments++;
                assigned.put(candidate.fixture.matchNumber(), candidate);
                if (solve()) {
                    return true;
                }
                assigned.remove(candidate.fixture.matchNumber());
                if (limitReached) {
                    return false;
                }
                backtracks++;
            }
            return false;
        }

        // Prunes early: if any unassigned fixture has no feasible option left, this branch is dead.
        private List<Candidate> optionsForMostConstrainedFixture() {
            List<Candidate> fewest = null;
            for (MatchFixture fixture : fixtures) {
                if (assigned.containsKey(fixture.matchNumber())) {
                    continue;
                }
                List<Candidate> feasible = new ArrayList<>();
                for (Candidate candidate : candidates.get(fixture.matchNumber())) {
                    if (timeLimitReached()) {
                        return List.of();
                    }
                    if (isFeasible(candidate)) {
                        feasible.add(candidate);
                    }
                }
                if (feasible.isEmpty()) {
                    return List.of();
                }
                // Fixtures are in match-number order, so the earlier match wins a tie.
                if (fewest == null || feasible.size() < fewest.size()) {
                    fewest = feasible;
                }
            }
            return fewest;
        }

        private boolean isFeasible(Candidate candidate) {
            return assigned.values().stream().noneMatch(other -> clashes(candidate, other));
        }

        private boolean clashes(Candidate candidate, Candidate other) {
            int buffer = input.bufferMinutes();
            boolean sameStadium = candidate.stadium.id().equals(other.stadium.id());
            if (sameStadium && SchedulingRules.overlaps(input.timeZone(),
                    candidate.start, candidate.end.plusMinutes(buffer),
                    other.start, other.end.plusMinutes(buffer))) {
                return true;
            }
            if (!Collections.disjoint(candidate.officialIds, other.officialIds)
                    && SchedulingRules.overlaps(input.timeZone(),
                        candidate.start, candidate.end, other.start, other.end)) {
                return true;
            }
            return SchedulingRules.shareTeam(candidate.fixture, other.fixture)
                && !teamHasEnoughTimeBetween(candidate, other);
        }

        private boolean teamHasEnoughTimeBetween(Candidate first, Candidate second) {
            Candidate earlier = first.start.isAfter(second.start) ? second : first;
            Candidate later = earlier == first ? second : first;
            long gap = SchedulingRules.gapMinutes(input.timeZone(), earlier.end, later.start);
            if (gap < input.constraints().minimumRecoveryMinutes()) {
                return false;
            }
            return !input.constraints().travelConstraintEnabled()
                || earlier.stadium.id().equals(later.stadium.id())
                || gap >= SchedulingRules.requiredTravelMinutes(
                    input.constraints(), earlier.stadium.id(), later.stadium.id());
        }

        // Greedy preference only: tries rarely needed, lightly used resources and small gaps first.
        private Comparator<Candidate> candidateOrder() {
            return Comparator
                .comparingLong(this::resourceDemand)
                .thenComparingLong(this::matchesAtStadium)
                .thenComparingLong(this::matchesForOfficials)
                .thenComparingLong(this::nearestTeamGap)
                .thenComparing(candidate -> candidate.start)
                .thenComparing(candidate -> candidate.stadium.id())
                .thenComparing(candidate -> candidate.officialIds.toString());
        }

        private long resourceDemand(Candidate candidate) {
            long demand = stadiumCandidateCounts.get(candidate.stadium.id());
            for (Long officialId : candidate.officialIds) {
                demand += officialCandidateCounts.get(officialId);
            }
            return demand;
        }

        private long matchesAtStadium(Candidate candidate) {
            return assigned.values().stream()
                .filter(match -> match.stadium.id().equals(candidate.stadium.id()))
                .count();
        }

        private long matchesForOfficials(Candidate candidate) {
            return assigned.values().stream()
                .flatMap(match -> match.officialIds.stream())
                .filter(candidate.officialIds::contains)
                .count();
        }

        private long nearestTeamGap(Candidate candidate) {
            return assigned.values().stream()
                .filter(match -> SchedulingRules.shareTeam(candidate.fixture, match.fixture))
                .mapToLong(match -> candidate.start.isAfter(match.start)
                    ? Duration.between(match.end, candidate.start).toMinutes()
                    : Duration.between(candidate.end, match.start).toMinutes())
                .min()
                .orElse(0);
        }

        // Records the timeout so callers can tell a stopped search from an exhausted one.
        private boolean timeLimitReached() {
            if (elapsedMillis(startNanos) >= searchLimits.getMaximumDurationMillis()) {
                limitReached = true;
            }
            return limitReached;
        }

        private List<ScheduledMatchDTO> scheduledMatches() {
            return fixtures.stream()
                .map(fixture -> assigned.get(fixture.matchNumber()).toScheduledMatch())
                .toList();
        }

        private CompleteSchedulingResult failure(List<SchedulingConflictDTO> conflicts) {
            Status status = limitReached ? Status.SEARCH_LIMIT_REACHED : Status.NO_FEASIBLE_SCHEDULE;
            return result(status, List.of(), List.of(), conflicts);
        }

        private CompleteSchedulingResult result(
                Status status,
                List<ScheduledMatchDTO> matches,
                List<String> validationSummary,
                List<SchedulingConflictDTO> conflicts) {
            return new CompleteSchedulingResult(input.tournamentId(), status, fixtures.size(),
                matches.size(), matches, nodes, backtracks, candidateAssignments,
                elapsedMillis(startNanos), validationSummary, conflicts);
        }
    }

    // One possible time, stadium and set of officials for a fixture.
    private record Candidate(
        MatchFixture fixture,
        LocalDateTime start,
        LocalDateTime end,
        StadiumDTO stadium,
        List<Long> officialIds
    ) {
        Candidate withOfficials(List<Long> selected) {
            return new Candidate(fixture, start, end, stadium, List.copyOf(selected));
        }

        ScheduledMatchDTO toScheduledMatch() {
            return new ScheduledMatchDTO(
                fixture, start, end, stadium.id(), stadium.name(), officialIds);
        }
    }
}
