package com.example.backend.security;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Rules for a new account password, based on Google's guidance
 * (https://support.google.com/accounts/answer/32040): standard ASCII characters only,
 * no leading or trailing space, at least 12 characters, and no personal details,
 * common words, sequences or keyboard patterns.
 *
 * Frontend/src/auth/passwordPolicy.js applies the same rules with the same messages;
 * change both together. Only passwords set through account creation are checked,
 * so existing accounts keep signing in with their current passwords.
 */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 12;
    // BCrypt reads at most 72 bytes and Spring Security rejects anything longer.
    // Only ASCII is allowed, so 72 bytes is also 72 characters.
    public static final int MAX_BYTES = 72;
    // A long passphrase is strong without mixing character types.
    public static final int PASSPHRASE_LENGTH = 20;
    private static final int PATTERN_RUN = 4;

    private static final List<String> COMMON_WORDS = List.of(
            "password", "passwd", "letmein", "welcome", "qwerty", "iloveyou", "changeme",
            "login", "monkey", "dragon", "sunshine", "football", "cricket", "tournament");
    private static final List<String> KEYBOARD_ROWS = List.of(
            "qwertyuiop", "asdfghjkl", "zxcvbnm", "qazwsxedcrfvtgbyhnujmikolp", "1qaz2wsx3edc4rfv5tgb");

    private PasswordPolicy() { }

    /** Returns every rule the password breaks, in a fixed order; an empty list means it is acceptable. */
    public static List<String> problems(String password, String email) {
        List<String> problems = new ArrayList<>();
        if (password == null || password.isEmpty()) {
            problems.add("Enter a password.");
            return problems;
        }
        if (password.length() < MIN_LENGTH) problems.add("Use at least " + MIN_LENGTH + " characters.");
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            problems.add("Use at most " + MAX_BYTES + " characters.");
        }
        if (!password.chars().allMatch(c -> c >= 0x20 && c <= 0x7e)) {
            problems.add("Use only standard letters, numbers, spaces and symbols (no accented letters or emoji).");
        }
        if (password.charAt(0) == ' ' || password.charAt(password.length() - 1) == ' ') {
            problems.add("Do not start or end the password with a space.");
        }
        if (characterTypes(password) < 3 && password.length() < PASSPHRASE_LENGTH) {
            problems.add("Mix at least three of: lowercase, uppercase, numbers and symbols, or use "
                    + PASSPHRASE_LENGTH + " or more characters.");
        }
        String lower = password.toLowerCase(Locale.ROOT);
        String name = email == null ? "" : email.trim().toLowerCase(Locale.ROOT).split("@", 2)[0];
        if (name.length() >= 3 && lower.contains(name)) problems.add("Do not include your email name.");
        if (containsCommonWord(lower)) problems.add("Avoid common words such as password, letmein or qwerty.");
        if (hasPattern(lower)) problems.add("Avoid sequences such as abcd or 1234 and repeats such as aaaa.");
        return problems;
    }

    static int characterTypes(String password) {
        boolean lower = false, upper = false, digit = false, symbol = false;
        for (char c : password.toCharArray()) {
            if (c >= 'a' && c <= 'z') lower = true;
            else if (c >= 'A' && c <= 'Z') upper = true;
            else if (c >= '0' && c <= '9') digit = true;
            else symbol = true;
        }
        return (lower ? 1 : 0) + (upper ? 1 : 0) + (digit ? 1 : 0) + (symbol ? 1 : 0);
    }

    // Catches simple substitutions such as p@ssw0rd and l3tm3in.
    private static boolean containsCommonWord(String lower) {
        String base = lower.replace('@', 'a').replace('4', 'a').replace('3', 'e').replace('0', 'o')
                .replace('$', 's').replace('5', 's').replace('7', 't');
        String withI = base.replace('1', 'i').replace('!', 'i');
        String withL = base.replace('1', 'l').replace('!', 'l');
        return COMMON_WORDS.stream().anyMatch(word -> withI.contains(word) || withL.contains(word));
    }

    private static boolean hasPattern(String lower) {
        for (int start = 0; start + PATTERN_RUN <= lower.length(); start++) {
            String window = lower.substring(start, start + PATTERN_RUN);
            if (isRepeat(window) || isStep(window, 1) || isStep(window, -1)) return true;
            String reversed = new StringBuilder(window).reverse().toString();
            for (String row : KEYBOARD_ROWS) {
                if (row.contains(window) || row.contains(reversed)) return true;
            }
        }
        return false;
    }

    private static boolean isRepeat(String window) {
        return window.chars().allMatch(c -> c == window.charAt(0));
    }

    // True for runs such as abcd, 1234, dcba or 4321 (ASCII letters and digits only, as in the frontend).
    private static boolean isStep(String window, int step) {
        for (int i = 0; i < window.length(); i++) {
            char c = window.charAt(i);
            if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9'))) return false;
            if (i > 0 && window.charAt(i) - window.charAt(i - 1) != step) return false;
        }
        return true;
    }
}
