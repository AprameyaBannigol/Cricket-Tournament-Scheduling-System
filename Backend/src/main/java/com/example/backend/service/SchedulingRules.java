package com.example.backend.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import com.example.backend.dto.AvailabilityDTO;
import com.example.backend.dto.MatchFixture;
import com.example.backend.dto.SchedulingConstraintsDTO;
import com.example.backend.dto.VenueTravelTimeDTO;

// Calculations needed by both the schedule search and the final schedule check.
final class SchedulingRules {

    private SchedulingRules() {
    }

    static boolean isAvailable(List<AvailabilityDTO> windows, LocalDateTime start, LocalDateTime end) {
        return windows.stream().anyMatch(window ->
            window.date().equals(start.toLocalDate())
                && window.date().equals(end.toLocalDate())
                && !start.toLocalTime().isBefore(window.startTime())
                && !end.toLocalTime().isAfter(window.endTime()));
    }

    // False when the clocks change during the interval or a local time is skipped or repeated.
    static boolean hasFixedUtcOffset(ZoneId zone, LocalDateTime start, LocalDateTime end) {
        List<ZoneOffset> startOffsets = zone.getRules().getValidOffsets(start);
        List<ZoneOffset> endOffsets = zone.getRules().getValidOffsets(end);
        return startOffsets.size() == 1 && startOffsets.equals(endOffsets);
    }

    static boolean overlaps(
            ZoneId zone,
            LocalDateTime firstStart,
            LocalDateTime firstEnd,
            LocalDateTime secondStart,
            LocalDateTime secondEnd) {
        return firstStart.atZone(zone).toInstant().isBefore(secondEnd.atZone(zone).toInstant())
            && secondStart.atZone(zone).toInstant().isBefore(firstEnd.atZone(zone).toInstant());
    }

    static long gapMinutes(ZoneId zone, LocalDateTime earlierEnd, LocalDateTime laterStart) {
        return Duration.between(earlierEnd.atZone(zone), laterStart.atZone(zone)).toMinutes();
    }

    static boolean shareTeam(MatchFixture first, MatchFixture second) {
        return first.team1Id().equals(second.team1Id())
            || first.team1Id().equals(second.team2Id())
            || first.team2Id().equals(second.team1Id())
            || first.team2Id().equals(second.team2Id());
    }

    // Travel times are directed: fromStadium hosts the team's earlier match, toStadium the later one.
    static int requiredTravelMinutes(
            SchedulingConstraintsDTO constraints, Long fromStadium, Long toStadium) {
        int venueTravel = constraints.venueTravelTimes().stream()
            .filter(travel -> travel.fromStadiumId().equals(fromStadium)
                && travel.toStadiumId().equals(toStadium))
            .mapToInt(VenueTravelTimeDTO::travelMinutes)
            .findFirst()
            .orElse(Integer.MAX_VALUE);
        return Math.max(constraints.minimumTravelMinutes(), venueTravel);
    }
}
