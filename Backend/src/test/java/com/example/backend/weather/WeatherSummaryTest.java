package com.example.backend.weather;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.example.backend.weather.WeatherSummary.RainRisk;

class WeatherSummaryTest {

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {
        "null, null, null, LOW",
        "39, 0.9, 3, LOW",
        "40, 0.0, 3, MEDIUM",
        "10, 1.0, 61, MEDIUM",
        "70, 0.0, 3, HIGH",
        "10, 5.0, 61, HIGH",
        "0, 0.0, 95, HIGH"
    })
    void classifiesRainRisk(Integer probability, Double precipitation, Integer code, RainRisk expected) {
        assertEquals(expected, WeatherSummary.rainRisk(probability, precipitation, code));
    }

    @ParameterizedTest
    @CsvSource(nullValues = "null", value = {
        "0, Clear sky", "2, Partly cloudy", "45, Fog", "53, Drizzle", "63, Rain",
        "81, Rain showers", "96, Thunderstorm", "null, Unknown"
    })
    void describesWeatherCodes(Integer code, String expected) {
        assertEquals(expected, WeatherSummary.conditions(code));
    }

    @Test
    void aggregatesHoursAndIgnoresMissingValues() {
        LocalDateTime start = LocalDateTime.of(2026, 12, 20, 10, 0);
        WeatherSummary summary = WeatherSummary.of(List.of(
            new HourlyWeather(start, 24.0, 20, 0.2, 9.0, 2),
            new HourlyWeather(start.plusHours(1), 27.5, 55, 1.0, 14.5, 61),
            new HourlyWeather(start.plusHours(2), null, null, null, null, null)));

        assertEquals(24.0, summary.minTemperatureC());
        assertEquals(27.5, summary.maxTemperatureC());
        assertEquals(55, summary.maxPrecipitationProbability());
        assertEquals(1.2, summary.totalPrecipitationMm());
        assertEquals(14.5, summary.maxWindSpeedKmh());
        assertEquals(61, summary.weatherCode());
        assertEquals("Rain", summary.conditions());
        assertEquals(RainRisk.MEDIUM, summary.rainRisk());
    }

    @Test
    void emptyDataGivesUnknownLowRisk() {
        WeatherSummary summary = WeatherSummary.of(List.of());
        assertNull(summary.totalPrecipitationMm());
        assertEquals("Unknown", summary.conditions());
        assertEquals(RainRisk.LOW, summary.rainRisk());
    }
}
