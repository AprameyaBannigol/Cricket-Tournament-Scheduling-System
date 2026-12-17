package com.example.backend.e3.dto;

import com.example.backend.e2.entity.SchedulingConstraints;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;

public record SchedulingConstraintsRequest(
        @NotNull(message = "Enter the minimum rest between a team's matches.")
        @PositiveOrZero(message = RECOVERY) Integer minimumRecoveryMinutes,
        @NotNull(message = "Enter the maximum matches per team per day.")
        @Positive(message = "Maximum matches per team per day must be at least 1.") Integer maxMatchesPerTeamPerDay,
        @NotNull(message = "Enter the maximum matches per stadium per day.")
        @Positive(message = "Maximum matches per stadium per day must be at least 1.") Integer maxMatchesPerStadiumPerDay,
        @NotNull(message = "Choose whether the travel constraint is used.") Boolean travelConstraintEnabled,
        @NotNull(message = "Enter the travel buffer.")
        @PositiveOrZero(message = TRAVEL) Integer minimumTravelMinutes,
        @NotNull(message = "Choose whether ground blackouts are avoided.") Boolean avoidGroundBlackouts,
        @NotNull(message = "Choose whether official blackouts are avoided.") Boolean avoidOfficialBlackouts,
        @NotNull(message = "Choose whether the night-to-morning restriction is used.") Boolean nightToMorningRestriction,
        @NotNull(message = "Choose whether reserve days are enforced.") Boolean reserveDayEnforced) {

    public static final String RECOVERY = "Minimum rest cannot be negative.";
    public static final String TRAVEL = "Travel buffer cannot be negative.";
    public static final String DAILY_LIMITS = "Maximum matches per team and per stadium per day must be at least 1.";

    public static SchedulingConstraintsRequest from(SchedulingConstraints row) {
        return new SchedulingConstraintsRequest(row.getMinimumRecoveryMinutes(),
            row.getMaxMatchesPerTeamPerDay(), row.getMaxMatchesPerStadiumPerDay(),
            row.getTravelConstraintEnabled(), row.getMinimumTravelMinutes(),
            row.getAvoidGroundBlackouts(), row.getAvoidOfficialBlackouts(),
            row.getNightToMorningRestriction(), row.getReserveDayEnforced());
    }
}
