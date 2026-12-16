package com.example.backend.weather;

import java.time.LocalDateTime;

// One forecast hour in the tournament time zone. Values may be null when the provider has no data.
public record HourlyWeather(
        LocalDateTime time,
        Double temperatureC,
        Integer precipitationProbability,
        Double precipitationMm,
        Double windSpeedKmh,
        Integer weatherCode) {
}
