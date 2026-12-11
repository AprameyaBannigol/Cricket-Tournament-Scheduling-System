package com.example.backend;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.security.access.prepost.PreAuthorize;

import com.example.backend.dto.SchedulingResult;
import com.example.backend.dto.CompleteSchedulingResult;
import com.example.backend.dto.TournamentInputDTO;
import com.example.backend.dto.TournamentSchedulingInputDTO;
import com.example.backend.service.FixtureGenerationService;
import com.example.backend.service.ScheduleAllocationService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/schedule")
public class ScheduleController {

    private final FixtureGenerationService fixtureGenerationService;
    private final ScheduleAllocationService scheduleAllocationService;

    public ScheduleController(
            FixtureGenerationService fixtureGenerationService,
            ScheduleAllocationService scheduleAllocationService) {
        this.fixtureGenerationService = fixtureGenerationService;
        this.scheduleAllocationService = scheduleAllocationService;
    }

    @PostMapping("/fixtures")
    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    public SchedulingResult generateFixtures(
            @Valid @RequestBody TournamentInputDTO tournament) {
        try {
            return fixtureGenerationService.generateFixtures(tournament);
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                exception.getMessage(),
                exception
            );
        }
    }

    @PostMapping("/generate")
    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    public ResponseEntity<CompleteSchedulingResult> generateSchedule(
            @Valid @RequestBody TournamentSchedulingInputDTO tournament) {
        CompleteSchedulingResult result = scheduleAllocationService.generateSchedule(tournament);
        HttpStatus status = switch (result.status()) {
            case SCHEDULE_GENERATED -> HttpStatus.OK;
            case INVALID_INPUT -> HttpStatus.BAD_REQUEST;
            case NO_FEASIBLE_SCHEDULE -> HttpStatus.UNPROCESSABLE_CONTENT;
            case SEARCH_LIMIT_REACHED -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        return ResponseEntity.status(status).body(result);
    }

}
