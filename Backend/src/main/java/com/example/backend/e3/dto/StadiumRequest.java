package com.example.backend.e3.dto;

import com.example.backend.validation.CheckedRequest;
import com.example.backend.validation.FieldChecks;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record StadiumRequest(
    @NotBlank(message = "Stadium name is required") @Size(max = 255) String name,
    @Size(max = 255) String shortName,
    @Size(max = 255) String groundType,
    @PositiveOrZero(message = CAPACITY) Integer capacity,
    // At least one pitch is an application rule; the database (chk_stadium_pitches) only refuses negatives.
    @Positive(message = PITCHES) Integer numberOfPitches,
    Boolean floodlights,
    @Size(max = 255) String curator,
    @Size(max = 255) String availabilityStatus,
    @DecimalMin(value = "-90.0", message = LATITUDE_RANGE)
    @DecimalMax(value = "90.0", message = LATITUDE_RANGE) Double latitude,
    @DecimalMin(value = "-180.0", message = LONGITUDE_RANGE)
    @DecimalMax(value = "180.0", message = LONGITUDE_RANGE) Double longitude
) implements CheckedRequest {

    @Override
    public void check(FieldChecks checks) {
        // The database check ck_stadium_coordinates_pair needs both or neither.
        checks.rejectIf(latitude == null && longitude != null, "latitude", COORDINATES_PAIR)
            .rejectIf(latitude != null && longitude == null, "longitude", COORDINATES_PAIR);
    }

    public static final String CAPACITY = "Stadium capacity cannot be negative";
    public static final String PITCHES = "Number of pitches must be positive";
    public static final String LATITUDE_RANGE = "Latitude must be between -90 and 90";
    public static final String LONGITUDE_RANGE = "Longitude must be between -180 and 180";
    public static final String COORDINATES_PAIR = "Provide both latitude and longitude, or neither";
    public record Response(
        Long stadiumId, Long tournamentId, String name, String shortName, String groundType,
        Integer capacity, Integer numberOfPitches, Boolean floodlights, String curator,
        String availabilityStatus, Double latitude, Double longitude
    ) {}
}
