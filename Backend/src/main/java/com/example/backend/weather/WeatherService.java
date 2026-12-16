package com.example.backend.weather;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.example.backend.e2.entity.Match;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.repository.MatchRepository;
import com.example.backend.e2.repository.StadiumRepository;
import com.example.backend.e2.repository.TournamentRepository;
import com.example.backend.e2.service.TournamentSchedulingDataLoader;

import jakarta.persistence.EntityNotFoundException;

// Database reads happen first and no transaction is held while the weather provider is called.
@Service
public class WeatherService {

    public enum ForecastStatus { AVAILABLE, NO_LOCATION, OUT_OF_RANGE, UNAVAILABLE }

    public record StadiumWeather(Long tournamentId, Long stadiumId, String stadium, Double latitude,
            Double longitude, LocalDate date, ForecastStatus status, String message, WeatherSummary summary,
            List<HourlyWeather> hours) {
    }

    public record MatchWeather(Long fixtureId, Long matchId, String team1, String team2, Long stadiumId,
            String stadium, LocalDateTime startTime, LocalDateTime endTime, ForecastStatus status,
            String message, WeatherSummary summary) {
    }

    static final String NO_LOCATION_MESSAGE = "Add latitude and longitude to this stadium to see its forecast";
    static final String OUT_OF_RANGE_MESSAGE =
        "Forecasts cover today and the next " + (OpenMeteoForecastClient.FORECAST_DAYS - 1) + " days only";

    private final TournamentRepository tournaments;
    private final StadiumRepository stadiums;
    private final MatchRepository matches;
    private final OpenMeteoForecastClient forecasts;

    public WeatherService(TournamentRepository tournaments, StadiumRepository stadiums, MatchRepository matches,
            OpenMeteoForecastClient forecasts) {
        this.tournaments = tournaments;
        this.stadiums = stadiums;
        this.matches = matches;
        this.forecasts = forecasts;
    }

    // Hourly forecast for one stadium on one day (today in the tournament time zone by default).
    public StadiumWeather stadiumForecast(Long tournamentId, Long stadiumId, LocalDate requestedDate) {
        requirePositive(tournamentId, "Tournament");
        requirePositive(stadiumId, "Stadium");
        Stadium stadium = stadiums.findByTournament_TournamentIdAndStadiumId(tournamentId, stadiumId)
            .orElseThrow(() -> new EntityNotFoundException("Stadium not found in this tournament: " + stadiumId));
        LocalDate date = requestedDate != null ? requestedDate
            : LocalDate.now(TournamentSchedulingDataLoader.TOURNAMENT_TIME_ZONE);
        if (!hasLocation(stadium)) {
            return stadiumWeather(tournamentId, stadium, date, ForecastStatus.NO_LOCATION, NO_LOCATION_MESSAGE, List.of());
        }
        List<HourlyWeather> hours;
        try {
            hours = forecasts.hourlyForecast(stadium.getLatitude(), stadium.getLongitude()).stream()
                .filter(hour -> hour.time().toLocalDate().equals(date)).toList();
        } catch (WeatherUnavailableException exception) {
            return stadiumWeather(tournamentId, stadium, date, ForecastStatus.UNAVAILABLE, exception.getMessage(), List.of());
        }
        if (hours.isEmpty()) {
            return stadiumWeather(tournamentId, stadium, date, ForecastStatus.OUT_OF_RANGE, OUT_OF_RANGE_MESSAGE, List.of());
        }
        return stadiumWeather(tournamentId, stadium, date, ForecastStatus.AVAILABLE, null, hours);
    }

    // Forecast for each fixture's match in the newest schedule version, fetched once per stadium.
    public List<MatchWeather> matchForecasts(Long tournamentId) {
        requirePositive(tournamentId, "Tournament");
        if (!tournaments.existsById(tournamentId)) {
            throw new EntityNotFoundException("Tournament not found: " + tournamentId);
        }
        List<Match> scheduled = matches.findLatestByFixture(tournamentId).values().stream()
            .sorted(Comparator.comparing(Match::getStartTime).thenComparing(Match::getMatchId))
            .toList();
        Map<Long, StadiumForecast> byStadium = new HashMap<>();
        return scheduled.stream().map(match -> {
            StadiumForecast forecast = byStadium.computeIfAbsent(match.getStadium().getStadiumId(),
                ignored -> load(match.getStadium()));
            return matchWeather(match, forecast);
        }).toList();
    }

    private StadiumForecast load(Stadium stadium) {
        if (!hasLocation(stadium)) return new StadiumForecast(ForecastStatus.NO_LOCATION, NO_LOCATION_MESSAGE, List.of());
        try {
            return new StadiumForecast(ForecastStatus.AVAILABLE, null,
                forecasts.hourlyForecast(stadium.getLatitude(), stadium.getLongitude()));
        } catch (WeatherUnavailableException exception) {
            return new StadiumForecast(ForecastStatus.UNAVAILABLE, exception.getMessage(), List.of());
        }
    }

    private static MatchWeather matchWeather(Match match, StadiumForecast forecast) {
        ForecastStatus status = forecast.status();
        String message = forecast.message();
        WeatherSummary summary = null;
        if (status == ForecastStatus.AVAILABLE) {
            List<HourlyWeather> window = hoursDuring(forecast.hours(), match.getStartTime(), match.getEndTime());
            if (window == null) {
                status = ForecastStatus.OUT_OF_RANGE;
                message = OUT_OF_RANGE_MESSAGE;
            } else {
                summary = WeatherSummary.of(window);
            }
        }
        var fixture = match.getFixture();
        return new MatchWeather(fixture.getFixtureId(), match.getMatchId(), fixture.getTeam1().getTeamName(),
            fixture.getTeam2().getTeamName(), match.getStadium().getStadiumId(), match.getStadium().getName(),
            match.getStartTime(), match.getEndTime(), status, message, summary);
    }

    // Returns every forecast hour that overlaps the match, or null if any of those hours is not forecast.
    static List<HourlyWeather> hoursDuring(List<HourlyWeather> hours, LocalDateTime start, LocalDateTime end) {
        LocalDateTime firstHour = start.truncatedTo(ChronoUnit.HOURS);
        List<HourlyWeather> window = hours.stream()
            .filter(hour -> !hour.time().isBefore(firstHour) && hour.time().isBefore(end))
            .toList();
        long expected = ChronoUnit.HOURS.between(firstHour, end.minusNanos(1).truncatedTo(ChronoUnit.HOURS)) + 1;
        return window.size() == expected ? window : null;
    }

    private static StadiumWeather stadiumWeather(Long tournamentId, Stadium stadium, LocalDate date,
            ForecastStatus status, String message, List<HourlyWeather> hours) {
        return new StadiumWeather(tournamentId, stadium.getStadiumId(), stadium.getName(), stadium.getLatitude(),
            stadium.getLongitude(), date, status, message, hours.isEmpty() ? null : WeatherSummary.of(hours), hours);
    }

    private static boolean hasLocation(Stadium stadium) {
        return stadium.getLatitude() != null && stadium.getLongitude() != null;
    }

    private static void requirePositive(Long id, String resource) {
        if (id == null || id <= 0) throw new IllegalArgumentException(resource + " ID must be positive");
    }

    private record StadiumForecast(ForecastStatus status, String message, List<HourlyWeather> hours) {
    }
}
