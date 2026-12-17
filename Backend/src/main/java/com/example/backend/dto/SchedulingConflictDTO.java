package com.example.backend.dto;

/**
 * A problem that stops scheduling. {@code area} names the setup page that fixes it (see the constants),
 * so the page can group problems and link to that page; it is null for problems with no setup page.
 */
public record SchedulingConflictDTO(
    String code,
    String message,
    Integer round,
    Integer matchNumber,
    String area
) {
    public static final String TOURNAMENT = "TOURNAMENT";
    public static final String TEAMS = "TEAMS";
    public static final String STADIUMS = "STADIUMS";
    public static final String OFFICIALS = "OFFICIALS";
    public static final String AVAILABILITY = "AVAILABILITY";
    public static final String MATCH_RULES = "MATCH_RULES";
    public static final String CONSTRAINTS = "CONSTRAINTS";
    public static final String TRAVEL_TIMES = "TRAVEL_TIMES";

    public SchedulingConflictDTO(String code, String message, Integer round, Integer matchNumber) {
        this(code, message, round, matchNumber, null);
    }

    public static SchedulingConflictDTO setup(String area, String message) {
        return new SchedulingConflictDTO("MISSING_SETUP", message, null, null, area);
    }
}
