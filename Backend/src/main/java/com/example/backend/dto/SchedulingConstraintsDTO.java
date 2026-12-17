package com.example.backend.dto;

import java.util.List;

// Daily limits are optional: null means no limit.
public record SchedulingConstraintsDTO(
    Integer minimumRecoveryMinutes,
    Boolean travelConstraintEnabled,
    Integer minimumTravelMinutes,
    List<VenueTravelTimeDTO> venueTravelTimes,
    Integer maxMatchesPerTeamPerDay,
    Integer maxMatchesPerStadiumPerDay
) {
    public SchedulingConstraintsDTO(
            Integer minimumRecoveryMinutes,
            Boolean travelConstraintEnabled,
            Integer minimumTravelMinutes,
            List<VenueTravelTimeDTO> venueTravelTimes) {
        this(minimumRecoveryMinutes, travelConstraintEnabled, minimumTravelMinutes,
            venueTravelTimes, null, null);
    }
}
