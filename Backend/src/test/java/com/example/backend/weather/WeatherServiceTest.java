package com.example.backend.weather;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.example.backend.e2.entity.Fixture;
import com.example.backend.e2.entity.Match;
import com.example.backend.e2.entity.Stadium;
import com.example.backend.e2.entity.Team;
import com.example.backend.e2.repository.MatchRepository;
import com.example.backend.e2.repository.StadiumRepository;
import com.example.backend.e2.repository.TournamentRepository;
import com.example.backend.weather.WeatherService.ForecastStatus;
import com.example.backend.weather.WeatherService.MatchWeather;
import com.example.backend.weather.WeatherService.StadiumWeather;
import com.example.backend.weather.WeatherSummary.RainRisk;

import jakarta.persistence.EntityNotFoundException;

class WeatherServiceTest {

    private static final LocalDate DAY = LocalDate.of(2026, 12, 20);

    private final TournamentRepository tournaments = mock(TournamentRepository.class);
    private final StadiumRepository stadiums = mock(StadiumRepository.class);
    private final MatchRepository matches = mock(MatchRepository.class);
    private final OpenMeteoForecastClient forecasts = mock(OpenMeteoForecastClient.class);
    private final WeatherService service = new WeatherService(tournaments, stadiums, matches, forecasts);

    @Test
    void matchWindowIncludesEveryOverlappingHour() {
        List<HourlyWeather> day = hours(DAY, 0, 24, 30);
        List<HourlyWeather> window = WeatherService.hoursDuring(day,
            DAY.atTime(10, 30), DAY.atTime(13, 30));
        assertEquals(List.of(10, 11, 12, 13), window.stream().map(hour -> hour.time().getHour()).toList());
        assertEquals(3, WeatherService.hoursDuring(day, DAY.atTime(10, 0), DAY.atTime(13, 0)).size());
    }

    @Test
    void matchWindowNotFullyForecastIsRejected() {
        List<HourlyWeather> morning = hours(DAY, 0, 12, 30);
        assertNull(WeatherService.hoursDuring(morning, DAY.atTime(10, 0), DAY.atTime(14, 0)));
        assertNull(WeatherService.hoursDuring(morning, DAY.plusDays(1).atTime(10, 0), DAY.plusDays(1).atTime(13, 0)));
    }

    @Test
    void matchForecastsReportStatusPerMatchAndFetchEachStadiumOnce() {
        Stadium located = stadium(1L, "Located Ground", 15.85, 74.5);
        Stadium unlocated = stadium(2L, "Unmapped Ground", null, null);
        Match rainy = match(11L, located, DAY.atTime(10, 0));
        Match tooFarAhead = match(12L, located, DAY.plusDays(30).atTime(10, 0));
        Match noLocation = match(13L, unlocated, DAY.atTime(14, 0));
        when(tournaments.existsById(5L)).thenReturn(true);
        when(matches.findLatestByFixture(5L)).thenReturn(Map.of(
            11L, rainy, 12L, tooFarAhead, 13L, noLocation));
        when(forecasts.hourlyForecast(15.85, 74.5)).thenReturn(hours(DAY, 0, 24, 80));

        List<MatchWeather> result = service.matchForecasts(5L);

        assertEquals(List.of(11L, 13L, 12L), result.stream().map(MatchWeather::matchId).toList());
        assertEquals(ForecastStatus.AVAILABLE, result.get(0).status());
        assertEquals(RainRisk.HIGH, result.get(0).summary().rainRisk());
        assertEquals(ForecastStatus.NO_LOCATION, result.get(1).status());
        assertNull(result.get(1).summary());
        assertEquals(ForecastStatus.OUT_OF_RANGE, result.get(2).status());
        assertEquals(WeatherService.OUT_OF_RANGE_MESSAGE, result.get(2).message());
        verify(forecasts, times(1)).hourlyForecast(anyDouble(), anyDouble());
    }

    @Test
    void providerFailureMarksMatchesUnavailableInsteadOfFailingTheRequest() {
        Stadium located = stadium(1L, "Located Ground", 15.85, 74.5);
        when(tournaments.existsById(5L)).thenReturn(true);
        when(matches.findLatestByFixture(5L)).thenReturn(Map.of(11L, match(11L, located, DAY.atTime(10, 0))));
        when(forecasts.hourlyForecast(15.85, 74.5))
            .thenThrow(new WeatherUnavailableException("The weather provider could not be reached", null));

        MatchWeather result = service.matchForecasts(5L).get(0);

        assertEquals(ForecastStatus.UNAVAILABLE, result.status());
        assertEquals("The weather provider could not be reached", result.message());
    }

    @Test
    void stadiumForecastReturnsOnlyTheRequestedDay() {
        Stadium located = stadium(1L, "Located Ground", 15.85, 74.5);
        when(stadiums.findByTournament_TournamentIdAndStadiumId(5L, 1L)).thenReturn(Optional.of(located));
        List<HourlyWeather> twoDays = new ArrayList<>(hours(DAY, 0, 24, 10));
        twoDays.addAll(hours(DAY.plusDays(1), 0, 24, 90));
        when(forecasts.hourlyForecast(15.85, 74.5)).thenReturn(twoDays);

        StadiumWeather result = service.stadiumForecast(5L, 1L, DAY.plusDays(1));

        assertEquals(ForecastStatus.AVAILABLE, result.status());
        assertEquals(24, result.hours().size());
        assertEquals(RainRisk.HIGH, result.summary().rainRisk());

        StadiumWeather beyond = service.stadiumForecast(5L, 1L, DAY.plusDays(20));
        assertEquals(ForecastStatus.OUT_OF_RANGE, beyond.status());
        assertEquals(List.of(), beyond.hours());
    }

    @Test
    void stadiumWithoutLocationIsNotSentToProvider() {
        when(stadiums.findByTournament_TournamentIdAndStadiumId(5L, 2L))
            .thenReturn(Optional.of(stadium(2L, "Unmapped Ground", null, null)));

        StadiumWeather result = service.stadiumForecast(5L, 2L, DAY);

        assertEquals(ForecastStatus.NO_LOCATION, result.status());
        verifyNoInteractions(forecasts);
    }

    @Test
    void unknownTournamentOrStadiumIsNotFound() {
        when(tournaments.existsById(9L)).thenReturn(false);
        when(stadiums.findByTournament_TournamentIdAndStadiumId(5L, 3L)).thenReturn(Optional.empty());
        assertThrows(EntityNotFoundException.class, () -> service.matchForecasts(9L));
        assertThrows(EntityNotFoundException.class, () -> service.stadiumForecast(5L, 3L, DAY));
        assertThrows(IllegalArgumentException.class, () -> service.stadiumForecast(0L, 3L, DAY));
    }

    private static List<HourlyWeather> hours(LocalDate date, int fromHour, int toHour, int probability) {
        List<HourlyWeather> hours = new ArrayList<>();
        for (int hour = fromHour; hour < toHour; hour++) {
            hours.add(new HourlyWeather(date.atTime(hour, 0), 25.0, probability, 0.0, 10.0, 3));
        }
        return hours;
    }

    private static Stadium stadium(Long id, String name, Double latitude, Double longitude) {
        Stadium stadium = new Stadium();
        stadium.setStadiumId(id);
        stadium.setName(name);
        stadium.setLatitude(latitude);
        stadium.setLongitude(longitude);
        return stadium;
    }

    private static Match match(Long id, Stadium stadium, LocalDateTime start) {
        Team first = new Team();
        first.setTeamName("Falcons");
        Team second = new Team();
        second.setTeamName("Owls");
        Fixture fixture = new Fixture();
        fixture.setFixtureId(id);
        fixture.setTeam1(first);
        fixture.setTeam2(second);
        Match match = new Match();
        match.setMatchId(id);
        match.setFixture(fixture);
        match.setStadium(stadium);
        match.setStartTime(start);
        match.setEndTime(start.plusHours(3));
        return match;
    }
}
