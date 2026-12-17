package com.example.backend.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;

import jakarta.servlet.http.HttpSession;

/**
 * Remembers, in the login session, a fingerprint of the password hash the person signed in with.
 * SessionAccountCheckFilter compares it on every request using the account it already loads,
 * so a password reset ends every other session with no extra query and no schema change.
 * Only a digest is kept in the session, never the hash itself.
 */
final class CredentialStamp {
    static final String ATTRIBUTE = CredentialStamp.class.getName();

    private CredentialStamp() { }

    static void store(HttpSession session, AppUser account) {
        session.setAttribute(ATTRIBUTE, of(account));
    }

    /** False when the password has changed since this session signed in. */
    static boolean stillValid(HttpSession session, AppUser account) {
        String current = of(account);
        Object saved = session.getAttribute(ATTRIBUTE);
        if (saved == null) {
            // Sessions are held in memory, so every session made after this code started has a stamp;
            // this only covers one that somehow lacks it, by stamping it now.
            session.setAttribute(ATTRIBUTE, current);
            return true;
        }
        return MessageDigest.isEqual(saved.toString().getBytes(StandardCharsets.US_ASCII),
                current.getBytes(StandardCharsets.US_ASCII));
    }

    private static String of(AppUser account) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(account.getPasswordHash().getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(digest);
        } catch (NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 is always available", impossible);
        }
    }
}
