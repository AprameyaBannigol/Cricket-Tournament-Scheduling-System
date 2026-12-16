package com.example.backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class LoginAttemptLimiterTest {

    private Instant now = Instant.parse("2026-12-15T10:00:00Z");
    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(new Clock() {
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    });

    @Test
    void locksAfterFiveFailuresAndUnlocksAfterFifteenMinutes() {
        for (int i = 0; i < 4; i++) limiter.recordFailure("a@example.org");
        assertEquals(Duration.ZERO, limiter.lockRemaining("a@example.org"));

        limiter.recordFailure("a@example.org");
        assertEquals(Duration.ofMinutes(15), limiter.lockRemaining("a@example.org"));
        assertEquals(Duration.ZERO, limiter.lockRemaining("other@example.org"));

        now = now.plus(Duration.ofMinutes(15));
        assertEquals(Duration.ZERO, limiter.lockRemaining("a@example.org"));
        limiter.recordFailure("a@example.org");
        assertEquals(Duration.ZERO, limiter.lockRemaining("a@example.org"), "count restarts after the lock");
    }

    @Test
    void failuresOutsideTheWindowAndSuccessfulLoginsResetTheCount() {
        for (int i = 0; i < 4; i++) limiter.recordFailure("b@example.org");
        now = now.plus(Duration.ofMinutes(16));
        limiter.recordFailure("b@example.org");
        assertEquals(Duration.ZERO, limiter.lockRemaining("b@example.org"));

        for (int i = 0; i < 3; i++) limiter.recordFailure("b@example.org");
        limiter.recordSuccess("b@example.org");
        limiter.recordFailure("b@example.org");
        assertEquals(Duration.ZERO, limiter.lockRemaining("b@example.org"));
    }
}
