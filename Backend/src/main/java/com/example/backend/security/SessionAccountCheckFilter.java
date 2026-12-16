package com.example.backend.security;

import java.io.IOException;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

/**
 * A login session stores the role chosen at login. If an admin later removes that role,
 * disables the account or deletes it, this filter ends the session on the user's next request,
 * so the request continues as anonymous (public reads still work, everything else gets 401).
 * Registered only inside the security chain by SecurityConfiguration, so it is not a @Component.
 */
class SessionAccountCheckFilter extends OncePerRequestFilter {
    private final AppUserRepository users;

    SessionAccountCheckFilter(AppUserRepository users) {
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        HttpSession session = request.getSession(false);
        if (session != null
                && session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY)
                        instanceof SecurityContext saved
                && saved.getAuthentication() != null
                && !stillAllowed(saved.getAuthentication())) {
            session.invalidate();
            SecurityContextHolder.clearContext();
        }
        chain.doFilter(request, response);
    }

    private boolean stillAllowed(Authentication authentication) {
        return users.findByEmailIgnoreCase(authentication.getName())
                .filter(AppUser::isEnabled)
                .map(account -> authentication.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .filter(authority -> authority.startsWith("ROLE_"))
                        .allMatch(authority -> account.getRoles().stream()
                                .anyMatch(role -> authority.equals("ROLE_" + role.name()))))
                .orElse(false);
    }
}
