package com.example.backend.security;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

/**
 * Slows down password guessing: after MAX_FAILURES wrong passwords for one email within WINDOW,
 * sign-in for that email is refused for LOCK_DURATION. A successful sign-in clears the count.
 * State is in memory, so it resets on restart and is per instance (enough for one Render instance).
 */
@Component
public class LoginAttemptLimiter {
    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final Duration LOCK_DURATION = Duration.ofMinutes(15);
    private static final int MAX_TRACKED_EMAILS = 10_000;

    private final Map<String, Attempts> attempts = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptLimiter() { this(Clock.systemUTC()); }

    LoginAttemptLimiter(Clock clock) { this.clock = clock; }

    /** Time left until the email may try again, or Duration.ZERO if it is not locked. */
    public Duration lockRemaining(String email) {
        Attempts current = attempts.get(email);
        if (current == null || current.lockedUntil() == null) return Duration.ZERO;
        Duration remaining = Duration.between(clock.instant(), current.lockedUntil());
        return remaining.isNegative() ? Duration.ZERO : remaining;
    }

    public void recordFailure(String email) {
        Instant now = clock.instant();
        if (attempts.size() >= MAX_TRACKED_EMAILS) attempts.values().removeIf(entry -> entry.expired(now));
        attempts.compute(email, (key, previous) -> {
            Attempts current = previous == null || previous.expired(now) ? new Attempts(0, now, null) : previous;
            int failures = current.failures() + 1;
            Instant lockedUntil = failures >= MAX_FAILURES ? now.plus(LOCK_DURATION) : null;
            return new Attempts(failures, current.windowStart(), lockedUntil);
        });
    }

    public void recordSuccess(String email) { attempts.remove(email); }

    private record Attempts(int failures, Instant windowStart, Instant lockedUntil) {
        boolean expired(Instant now) {
            return lockedUntil != null ? !now.isBefore(lockedUntil) : !now.isBefore(windowStart.plus(WINDOW));
        }
    }
}
