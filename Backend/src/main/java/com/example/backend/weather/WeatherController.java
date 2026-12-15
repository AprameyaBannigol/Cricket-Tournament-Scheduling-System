package com.example.backend.weather;

import java.time.LocalDate;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.example.backend.weather.WeatherService.MatchWeather;
import com.example.backend.weather.WeatherService.StadiumWeather;

// Read-only forecasts; access mirrors the existing stadium and match listings.
@RestController
@RequestMapping("/api/tournaments/{tournamentId}")
public class WeatherController {

    private final WeatherService service;

    public WeatherController(WeatherService service) {
        this.service = service;
    }

    @GetMapping("/stadiums/{stadiumId}/weather")
    @PreAuthorize("!hasRole('ORGANIZER') or @permissions.canManageTournament(authentication,#tournamentId)")
    public StadiumWeather stadiumWeather(@PathVariable Long tournamentId, @PathVariable Long stadiumId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.stadiumForecast(tournamentId, stadiumId, date);
    }

    @GetMapping("/matches/weather")
    public List<MatchWeather> matchWeather(@PathVariable Long tournamentId) {
        return service.matchForecasts(tournamentId);
    }
}
