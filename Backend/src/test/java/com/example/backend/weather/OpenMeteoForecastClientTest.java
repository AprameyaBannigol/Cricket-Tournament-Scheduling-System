package com.example.backend.weather;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withBadRequest;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.hamcrest.Matchers.startsWith;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class OpenMeteoForecastClientTest {

    private static final String FORECAST = """
        {"latitude":15.85,"longitude":74.5,"generationtime_ms":0.4,"utc_offset_seconds":19800,
         "timezone":"Asia/Kolkata","timezone_abbreviation":"GMT+5:30","elevation":751.0,
         "hourly_units":{"time":"iso8601","temperature_2m":"°C"},
         "hourly":{"time":["2026-12-15T00:00","2026-12-15T01:00"],
                   "temperature_2m":[21.4,20.9],
                   "precipitation_probability":[10,null],
                   "precipitation":[0.0,0.4],
                   "wind_speed_10m":[6.1,7.0],
                   "weather_code":[1,61]}}
        """;

    private final RestClient.Builder builder = RestClient.builder().baseUrl("https://weather.test");
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
    private final TestClock clock = new TestClock(Instant.parse("2026-12-15T04:00:00Z"));
    private final OpenMeteoForecastClient client =
        new OpenMeteoForecastClient(builder.build(), Duration.ofMinutes(30), clock);

    @Test
    void requestsHourlyForecastInTournamentTimeZoneAndParsesIt() {
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast")))
            .andExpect(method(HttpMethod.GET))
            .andExpect(queryParam("latitude", "15.8497"))
            .andExpect(queryParam("longitude", "74.4977"))
            .andExpect(queryParam("forecast_days", "16"))
            .andExpect(queryParam("timezone", "Asia/Kolkata"))
            .andExpect(queryParam("hourly",
                "temperature_2m,precipitation_probability,precipitation,wind_speed_10m,weather_code"))
            .andRespond(withSuccess(FORECAST, MediaType.APPLICATION_JSON));

        List<HourlyWeather> hours = client.hourlyForecast(15.84968, 74.49771);

        server.verify();
        assertEquals(2, hours.size());
        assertEquals(new HourlyWeather(LocalDateTime.of(2026, 12, 15, 0, 0), 21.4, 10, 0.0, 6.1, 1), hours.get(0));
        assertNull(hours.get(1).precipitationProbability());
        assertEquals(61, hours.get(1).weatherCode());
    }

    @Test
    void reusesCachedForecastUntilItExpires() {
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast")))
            .andRespond(withSuccess(FORECAST, MediaType.APPLICATION_JSON));
        client.hourlyForecast(15.85, 74.5);
        clock.advance(Duration.ofMinutes(29));
        client.hourlyForecast(15.85, 74.5);
        server.verify();

        server.reset();
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast")))
            .andRespond(withSuccess(FORECAST, MediaType.APPLICATION_JSON));
        clock.advance(Duration.ofMinutes(2));
        client.hourlyForecast(15.85, 74.5);
        server.verify();
    }

    @Test
    void providerErrorsBecomeWeatherUnavailable() {
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast"))).andRespond(withServerError());
        assertThrows(WeatherUnavailableException.class, () -> client.hourlyForecast(15.85, 74.5));

        server.reset();
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast")))
            .andRespond(withBadRequest().contentType(MediaType.APPLICATION_JSON)
                .body("{\"error\":true,\"reason\":\"Latitude must be in range of -90 to 90°.\"}"));
        assertThrows(WeatherUnavailableException.class, () -> client.hourlyForecast(15.85, 74.5));
    }

    @Test
    void responseWithoutHourlyDataIsUnavailable() {
        server.expect(requestTo(startsWith("https://weather.test/v1/forecast")))
            .andRespond(withSuccess("{\"latitude\":15.85}", MediaType.APPLICATION_JSON));
        assertThrows(WeatherUnavailableException.class, () -> client.hourlyForecast(15.85, 74.5));
    }

    private static final class TestClock extends Clock {
        private Instant now;

        TestClock(Instant now) { this.now = now; }

        void advance(Duration duration) { now = now.plus(duration); }

        @Override public ZoneId getZone() { return ZoneOffset.UTC; }

        @Override public Clock withZone(ZoneId zone) { return this; }

        @Override public Instant instant() { return now; }
    }
}
