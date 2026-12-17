package com.example.backend.e3.dto;

import com.example.backend.validation.CheckedRequest;
import com.example.backend.validation.FieldChecks;

import java.time.LocalDate;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record TournamentRequest(
    @NotBlank(message = "Tournament name is required") @Size(max = 255) String name,
    @Size(max = 255) String edition,
    @Size(max = 255) String category,
    @Size(max = 255) String season,
    // The production database requires both dates (NOT NULL) and end_date >= start_date (chk_tournament_dates).
    @NotNull(message = "Enter the start date.") LocalDate startDate,
    @NotNull(message = "Enter the end date.") LocalDate endDate,
    @Size(max = 255) String hostInstitution,
    @Size(max = 255) String ballType,
    @Size(max = 255) String status
) implements CheckedRequest {

    public static final String DATE_ORDER = "End date must be on or after the start date.";

    @Override
    public void check(FieldChecks checks) {
        checks.rejectIf(startDate != null && endDate != null && endDate.isBefore(startDate), "endDate", DATE_ORDER);
    }

    public record Response(
        Long tournamentId, String name, String edition, String category, String season,
        LocalDate startDate, LocalDate endDate, String hostInstitution, String ballType, String status
    ) {}
}
