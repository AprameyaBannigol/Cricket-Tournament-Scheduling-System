package com.example.backend.weather;

import java.util.Comparator;
import java.util.List;
import java.util.Objects;

// Aggregates forecast hours into the figures an organizer needs to judge weather risk.
public record WeatherSummary(
        Double minTemperatureC,
        Double maxTemperatureC,
        Integer maxPrecipitationProbability,
        Double totalPrecipitationMm,
        Double maxWindSpeedKmh,
        Integer weatherCode,
        String conditions,
        RainRisk rainRisk) {

    public enum RainRisk { LOW, MEDIUM, HIGH }

    // Thresholds for interrupted play; adjust here if the team agrees on different limits.
    static final int HIGH_RISK_PROBABILITY = 70;
    static final int MEDIUM_RISK_PROBABILITY = 40;
    static final double HIGH_RISK_PRECIPITATION_MM = 5.0;
    static final double MEDIUM_RISK_PRECIPITATION_MM = 1.0;

    static WeatherSummary of(List<HourlyWeather> hours) {
        Double minTemperature = hours.stream().map(HourlyWeather::temperatureC).filter(Objects::nonNull)
            .min(Comparator.naturalOrder()).orElse(null);
        Double maxTemperature = hours.stream().map(HourlyWeather::temperatureC).filter(Objects::nonNull)
            .max(Comparator.naturalOrder()).orElse(null);
        Integer maxProbability = hours.stream().map(HourlyWeather::precipitationProbability)
            .filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
        List<Double> amounts = hours.stream().map(HourlyWeather::precipitationMm).filter(Objects::nonNull).toList();
        Double totalPrecipitation = amounts.isEmpty() ? null
            : Math.round(amounts.stream().mapToDouble(Double::doubleValue).sum() * 10d) / 10d;
        Double maxWind = hours.stream().map(HourlyWeather::windSpeedKmh).filter(Objects::nonNull)
            .max(Comparator.naturalOrder()).orElse(null);
        // Higher WMO codes describe heavier weather, so the maximum is the worst condition in the window.
        Integer worstCode = hours.stream().map(HourlyWeather::weatherCode).filter(Objects::nonNull)
            .max(Comparator.naturalOrder()).orElse(null);
        return new WeatherSummary(minTemperature, maxTemperature, maxProbability, totalPrecipitation, maxWind,
            worstCode, conditions(worstCode), rainRisk(maxProbability, totalPrecipitation, worstCode));
    }

    static RainRisk rainRisk(Integer probability, Double precipitationMm, Integer weatherCode) {
        int chance = probability == null ? 0 : probability;
        double amount = precipitationMm == null ? 0 : precipitationMm;
        boolean thunderstorm = weatherCode != null && weatherCode >= 95;
        if (thunderstorm || chance >= HIGH_RISK_PROBABILITY || amount >= HIGH_RISK_PRECIPITATION_MM) {
            return RainRisk.HIGH;
        }
        if (chance >= MEDIUM_RISK_PROBABILITY || amount >= MEDIUM_RISK_PRECIPITATION_MM) {
            return RainRisk.MEDIUM;
        }
        return RainRisk.LOW;
    }

    // Plain-language WMO weather interpretation codes used by Open-Meteo.
    static String conditions(Integer code) {
        if (code == null) return "Unknown";
        if (code == 0) return "Clear sky";
        if (code <= 3) return "Partly cloudy";
        if (code == 45 || code == 48) return "Fog";
        if (code >= 51 && code <= 57) return "Drizzle";
        if (code >= 61 && code <= 67) return "Rain";
        if (code >= 71 && code <= 77) return "Snow";
        if (code >= 80 && code <= 82) return "Rain showers";
        if (code == 85 || code == 86) return "Snow showers";
        if (code >= 95) return "Thunderstorm";
        return "Unknown";
    }
}
