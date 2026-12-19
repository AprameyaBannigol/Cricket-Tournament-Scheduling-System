package com.example.backend.e3.dto;

import java.math.BigDecimal;

import com.example.backend.e2.entity.MatchConfiguration;
import com.example.backend.validation.CheckedRequest;
import com.example.backend.validation.FieldChecks;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record MatchConfigurationRequest(
        @NotBlank(message = "Choose a match format.") @Size(max = 255) String matchFormat,
        @NotNull(message = "Enter the overs per innings.")
        @Positive(message = "Overs per innings must be greater than zero.") Integer oversPerInnings,
        @NotNull(message = "Enter the maximum overs per bowler.")
        @Positive(message = "Maximum overs per bowler must be greater than zero.") Integer maxBowlerOvers,
        // Matches the database check chk_powerplay_overs: empty, or at least one over.
        @Positive(message = POWERPLAY_MESSAGE) Integer powerplayOvers,
        @NotNull(message = "Enter the innings break in minutes.")
        @PositiveOrZero(message = "Innings break cannot be negative.") Integer inningsBreakMinutes,
        @NotNull(message = "Enter the match duration in minutes.")
        @Positive(message = "Match duration must be greater than zero.") Integer matchDurationMinutes,
        // Matches the database check chk_match_config_dls: empty, or at least one over.
        @Positive(message = DLS_MESSAGE) Integer minOversForDls,
        @NotNull(message = "Enter the points for a win.") @PositiveOrZero(message = POINTS_MESSAGE)
        @Digits(integer = 36, fraction = 2, message = DECIMALS_MESSAGE) BigDecimal pointsForWin,
        @NotNull(message = "Enter the points for a tie or no result.") @PositiveOrZero(message = POINTS_MESSAGE)
        @Digits(integer = 36, fraction = 2, message = DECIMALS_MESSAGE) BigDecimal pointsForTie,
        @NotNull(message = "Enter the points for a loss.") @PositiveOrZero(message = POINTS_MESSAGE)
        @Digits(integer = 36, fraction = 2, message = DECIMALS_MESSAGE) BigDecimal pointsForLoss,
        @NotNull(message = "Choose whether super overs are used.") Boolean superOverEnabled) implements CheckedRequest {

    public static final String DLS_MESSAGE =
        "Minimum overs for DLS must be greater than zero. Leave empty if DLS is not used.";
    public static final String POWERPLAY_MESSAGE =
        "Powerplay overs must be greater than zero. Leave empty if there is no powerplay.";
    public static final String BOWLER_OVERS_MESSAGE = "Maximum overs per bowler cannot exceed overs per innings.";
    public static final String POWERPLAY_LIMIT_MESSAGE = "Powerplay overs cannot exceed overs per innings.";
    public static final String POINTS_MESSAGE = "Points awarded cannot be negative.";
    private static final String DECIMALS_MESSAGE = "Points can have at most two decimal places.";

    @Override
    public void check(FieldChecks checks) {
        checks.rejectIf(FieldChecks.exceeds(maxBowlerOvers, oversPerInnings), "maxBowlerOvers",
                BOWLER_OVERS_MESSAGE)
            .rejectIf(FieldChecks.exceeds(powerplayOvers, oversPerInnings), "powerplayOvers",
                POWERPLAY_LIMIT_MESSAGE)
            .rejectIf(FieldChecks.exceeds(minOversForDls, oversPerInnings), "minOversForDls",
                "Minimum overs for DLS cannot exceed overs per innings.")
            .rejectIf(inningsBreakMinutes != null && matchDurationMinutes != null
                    && inningsBreakMinutes >= matchDurationMinutes, "inningsBreakMinutes",
                "Innings break must be shorter than the match duration.");
    }

    public static MatchConfigurationRequest from(MatchConfiguration row) {
        return new MatchConfigurationRequest(row.getMatchFormat(), row.getOversPerInnings(),
            row.getMaxBowlerOvers(), row.getPowerplayOvers(), row.getInningsBreakMinutes(),
            row.getMatchDurationMinutes(), row.getMinOversForDls(), row.getPointsForWin(),
            row.getPointsForTie(), row.getPointsForLoss(), row.getSuperOverEnabled());
    }
}
