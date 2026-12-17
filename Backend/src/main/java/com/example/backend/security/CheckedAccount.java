package com.example.backend.security;

import org.springframework.security.core.Authentication;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

/**
 * The signed-in account that SessionAccountCheckFilter has just re-checked against the database
 * for the current request. Later checks in the same request reuse its id instead of loading
 * the account again. It lives only for one request, so session revocation is unaffected.
 */
record CheckedAccount(Long id, String email) {
    static final String ATTRIBUTE = CheckedAccount.class.getName();

    static Long idFor(Authentication authentication) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (authentication == null || attributes == null) return null;
        return attributes.getAttribute(ATTRIBUTE, RequestAttributes.SCOPE_REQUEST) instanceof CheckedAccount account
                && account.email().equalsIgnoreCase(authentication.getName()) ? account.id() : null;
    }
}
