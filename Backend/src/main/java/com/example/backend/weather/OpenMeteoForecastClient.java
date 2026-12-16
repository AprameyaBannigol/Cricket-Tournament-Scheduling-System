package com.example.backend.weather;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.example.backend.e2.service.TournamentSchedulingDataLoader;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

// Fetches hourly forecasts from Open-Meteo (free, no API key) and caches them per location.
@Component
public class OpenMeteoForecastClient {

    static final int FORECAST_DAYS = 16;
    private static final String HOURLY_VARIABLES =
        "temperature_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code";
    private static final int MAX_CACHED_LOCATIONS = 256;

    private final RestClient restClient;
    private final Duration cacheDuration;
    private final Clock clock;
    private final Map<Location, CachedForecast> cache = new ConcurrentHashMap<>();

    @Autowired
    public OpenMeteoForecastClient(RestClient weatherRestClient,
            @Value("${weather.cache-minutes:30}") long cacheMinutes) {
        this(weatherRestClient, Duration.ofMinutes(cacheMinutes), Clock.systemUTC());
    }

    OpenMeteoForecastClient(RestClient restClient, Duration cacheDuration, Clock clock) {
        this.restClient = restClient;
        this.cacheDuration = cacheDuration;
        this.clock = clock;
    }

    // Returns up to 16 days of hourly weather, starting at 00:00 today in the tournament time zone.
    public List<HourlyWeather> hourlyForecast(double latitude, double longitude) {
        Location location = new Location(round(latitude), round(longitude));
        Instant now = clock.instant();
        CachedForecast cached = cache.get(location);
        if (cached != null && now.isBefore(cached.expiresAt())) {
            return cached.hours();
        }
        List<HourlyWeather> hours = fetch(location);
        if (cache.size() >= MAX_CACHED_LOCATIONS) {
            cache.values().removeIf(entry -> !now.isBefore(entry.expiresAt()));
        }
        cache.put(location, new CachedForecast(hours, now.plus(cacheDuration)));
        return hours;
    }

    private List<HourlyWeather> fetch(Location location) {
        ForecastResponse response;
        try {
            response = restClient.get()
                .uri(uri -> uri.path("/v1/forecast")
                    .queryParam("latitude", location.latitude())
                    .queryParam("longitude", location.longitude())
                    .queryParam("hourly", HOURLY_VARIABLES)
                    .queryParam("forecast_days", FORECAST_DAYS)
                    .queryParam("timezone", TournamentSchedulingDataLoader.TOURNAMENT_TIME_ZONE.getId())
                    .build())
                .retrieve()
                .body(ForecastResponse.class);
        } catch (RestClientException exception) {
            throw new WeatherUnavailableException("The weather provider could not be reached", exception);
        }
        return toHours(response);
    }

    private static List<HourlyWeather> toHours(ForecastResponse response) {
        Hourly hourly = response == null ? null : response.hourly();
        if (hourly == null || hourly.time() == null) {
            throw new WeatherUnavailableException("The weather provider returned no hourly forecast", null);
        }
        List<HourlyWeather> hours = new ArrayList<>(hourly.time().size());
        try {
            for (int index = 0; index < hourly.time().size(); index++) {
                hours.add(new HourlyWeather(
                    LocalDateTime.parse(hourly.time().get(index)),
                    valueAt(hourly.temperature_2m(), index),
                    toInteger(valueAt(hourly.precipitation_probability(), index)),
                    valueAt(hourly.precipitation(), index),
                    valueAt(hourly.wind_speed_10m(), index),
                    toInteger(valueAt(hourly.weather_code(), index))));
            }
        } catch (RuntimeException exception) {
            throw new WeatherUnavailableException("The weather provider returned an unreadable forecast", exception);
        }
        return List.copyOf(hours);
    }

    private static Double valueAt(List<Double> values, int index) {
        return values == null || index >= values.size() ? null : values.get(index);
    }

    private static Integer toInteger(Double value) {
        return value == null ? null : (int) Math.round(value);
    }

    // Four decimals (about 11 m) so nearby requests share one cache entry.
    private static double round(double value) {
        return Math.round(value * 10_000d) / 10_000d;
    }

    private record Location(double latitude, double longitude) {
    }

    private record CachedForecast(List<HourlyWeather> hours, Instant expiresAt) {
    }

    // Field names match the Open-Meteo JSON keys.
    @JsonIgnoreProperties(ignoreUnknown = true)
    record ForecastResponse(Hourly hourly) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Hourly(List<String> time, List<Double> temperature_2m, List<Double> precipitation_probability,
            List<Double> precipitation, List<Double> wind_speed_10m, List<Double> weather_code) {
    }
}
