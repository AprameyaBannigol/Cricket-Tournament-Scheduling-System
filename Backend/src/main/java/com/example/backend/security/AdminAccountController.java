package com.example.backend.security;

import java.util.List;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * Account management for administrators. Every endpoint is ADMIN-only (class-level @PreAuthorize).
 * Rules shared by the endpoints below:
 * - An administrator cannot disable, delete or remove ADMIN from their own account.
 * - At least one enabled administrator always remains (checked under a row lock, see requireAnotherActiveAdmin).
 * - Disabling, deleting, removing a role or resetting a password ends the person's sessions on their
 *   next request (SessionAccountCheckFilter with CredentialStamp).
 * - Tournaments, teams, fixtures and results never reference accounts; removing an account only removes
 *   its own role and assignment rows.
 */
@RestController
@RequestMapping("/api/admin/accounts")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAccountController {
    private final AppUserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbc;
    private final LoginAttemptLimiter loginAttempts;

    public AdminAccountController(AppUserRepository users, PasswordEncoder passwordEncoder, JdbcTemplate jdbc,
            LoginAttemptLimiter loginAttempts) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jdbc = jdbc;
        this.loginAttempts = loginAttempts;
    }

    @PostMapping
    @Transactional
    public AccountResponse create(@Valid @RequestBody CreateAccountRequest request) {
        String email = request.email().trim().toLowerCase();
        // The password is checked as typed (never trimmed), so the stored hash matches what the person will enter.
        requireAcceptablePassword(request.password(), email);
        if (users.existsByEmailIgnoreCase(email)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Email is already registered");
        Set<AppRole> roles = request.roles();
        AppUser saved = users.saveAndFlush(new AppUser(email, passwordEncoder.encode(request.password()), roles));
        return new AccountResponse(saved.getId(), saved.getEmail(), saved.getRoles());
    }

    @PutMapping("/{userId}/roles")
    @Transactional
    public AccountResponse replaceRoles(@PathVariable Long userId, @Valid @RequestBody RolesRequest request,
            Authentication authentication) {
        AppUser account = findAccount(userId);
        if (account.getRoles().contains(AppRole.ADMIN) && !request.roles().contains(AppRole.ADMIN)) {
            if (isSelf(account, authentication)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "You can't remove the Administrator role from your own account.");
            }
            requireAnotherActiveAdmin(account);
        }
        account.replaceRoles(request.roles());
        AppUser saved = users.saveAndFlush(account);
        return new AccountResponse(saved.getId(), saved.getEmail(), saved.getRoles());
    }

    // Disabling keeps the account and its assignments, so reactivating restores the same access.
    @PutMapping("/{userId}/enabled")
    @Transactional
    public ResponseEntity<Void> setEnabled(@PathVariable Long userId, @Valid @RequestBody EnabledRequest request,
            Authentication authentication) {
        AppUser account = findAccount(userId);
        if (!request.enabled()) {
            if (isSelf(account, authentication)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "You can't deactivate your own account.");
            }
            requireAnotherActiveAdmin(account);
        }
        account.setEnabled(request.enabled());
        users.saveAndFlush(account);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{userId}/password")
    @Transactional
    public ResponseEntity<Void> resetPassword(@PathVariable Long userId, @Valid @RequestBody PasswordRequest request,
            Authentication authentication, HttpServletRequest servletRequest) {
        AppUser account = findAccount(userId);
        requireAcceptablePassword(request.password(), account.getEmail());
        account.changePasswordHash(passwordEncoder.encode(request.password()));
        users.saveAndFlush(account);
        // A reset also lifts a sign-in lockout, so the person can use the new password straight away.
        loginAttempts.recordSuccess(account.getEmail());
        if (isSelf(account, authentication)) {
            // Keep the administrator who made the change signed in here; their other sessions still end.
            HttpSession session = servletRequest.getSession(false);
            if (session != null) CredentialStamp.store(session, account);
        }
        return ResponseEntity.noContent().build();
    }

    // Removes the account with its roles and assignments. Tournaments, teams and match history are untouched.
    @DeleteMapping("/{userId}")
    @Transactional
    public ResponseEntity<Void> delete(@PathVariable Long userId, Authentication authentication) {
        AppUser account = findAccount(userId);
        if (isSelf(account, authentication)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You can't delete your own account.");
        }
        requireAnotherActiveAdmin(account);
        jdbc.update("delete from organizer_tournament_assignment where user_id=?", userId);
        jdbc.update("delete from team_manager_assignment where user_id=?", userId);
        try {
            users.delete(account);
            users.flush();
        } catch (DataIntegrityViolationException stillReferenced) {
            // Only reachable if a future table starts referencing accounts; the transaction rolls back.
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "This account is still linked to other records, so it can't be deleted. Deactivate it instead.");
        }
        return ResponseEntity.noContent().build();
    }

    // Assignments have nothing to return, so they answer 204 No Content (an empty 200 is not valid JSON).
    // Assigning an existing pair again is accepted and changes nothing.
    @PostMapping("/organizer-assignment")
    @Transactional
    public ResponseEntity<Void> assignOrganizer(@Valid @RequestBody OrganizerAssignment request) {
        requireUserRole(request.userId(), AppRole.ORGANIZER);
        requireExists("select exists(select 1 from tournament where tournament_id=?)", request.tournamentId(), "Tournament not found");
        jdbc.update("insert into organizer_tournament_assignment(user_id,tournament_id) values (?,?) on conflict do nothing",
                request.userId(), request.tournamentId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/team-manager-assignment")
    @Transactional
    public ResponseEntity<Void> assignTeamManager(@Valid @RequestBody TeamAssignment request) {
        requireUserRole(request.userId(), AppRole.TEAM_MANAGER);
        requireExists("select exists(select 1 from team where team_id=?)", request.teamId(), "Team not found");
        jdbc.update("insert into team_manager_assignment(user_id,team_id) values (?,?) on conflict do nothing",
                request.userId(), request.teamId());
        return ResponseEntity.noContent().build();
    }

    // Unassigning removes only the link; the tournament or team itself is not changed.
    @DeleteMapping("/{userId}/tournaments/{tournamentId}")
    @Transactional
    public ResponseEntity<Void> unassignOrganizer(@PathVariable Long userId, @PathVariable Long tournamentId) {
        int removed = jdbc.update("delete from organizer_tournament_assignment where user_id=? and tournament_id=?",
                userId, tournamentId);
        if (removed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That account does not manage this tournament.");
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{userId}/teams/{teamId}")
    @Transactional
    public ResponseEntity<Void> unassignTeamManager(@PathVariable Long userId, @PathVariable Long teamId) {
        int removed = jdbc.update("delete from team_manager_assignment where user_id=? and team_id=?", userId, teamId);
        if (removed == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That account does not manage this team.");
        return ResponseEntity.noContent().build();
    }

    private AppUser findAccount(Long userId) {
        return users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found"));
    }

    private static boolean isSelf(AppUser account, Authentication authentication) {
        return authentication != null && account.getEmail().equalsIgnoreCase(authentication.getName());
    }

    private static void requireAcceptablePassword(String password, String email) {
        List<String> problems = PasswordPolicy.problems(password, email);
        if (!problems.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, String.join(" ", problems));
    }

    /**
     * Refuses a change that would leave no enabled administrator. The admin rows are locked first, so two
     * administrators disabling or deleting each other at the same moment are handled one after the other:
     * the second count runs after the first change has committed and sees it.
     */
    private void requireAnotherActiveAdmin(AppUser account) {
        if (!account.isEnabled() || !account.getRoles().contains(AppRole.ADMIN)) return;
        jdbc.queryForList("select user_id from app_user where user_id in "
                + "(select user_id from app_user_role where role='ADMIN') for update", Long.class);
        Long others = jdbc.queryForObject("select count(*) from app_user u join app_user_role r on r.user_id=u.user_id "
                + "where r.role='ADMIN' and u.enabled = true and u.user_id <> ?", Long.class, account.getId());
        if (others == null || others == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "At least one active administrator must remain.");
        }
    }

    private void requireExists(String sql, Long id, String message) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject(sql, Boolean.class, id))) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, message);
        }
    }

    private void requireUserRole(Long id, AppRole role) {
        AppUser user = findAccount(id);
        if (!user.getRoles().contains(role)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Account must have role " + role);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> handleAdminRequestError(ResponseStatusException exception) {
        return ResponseEntity.status(exception.getStatusCode())
                .body(ProblemDetail.forStatusAndDetail(exception.getStatusCode(), exception.getReason()));
    }

    // Password rules live in PasswordPolicy; @Size only bounds the input before it is checked and hashed.
    public record CreateAccountRequest(
            @NotBlank(message = "Enter an email address") @Email(message = "Enter a valid email address")
            @Size(max = 320, message = "Email address is too long") String email,
            @NotNull(message = "Enter a password") @Size(max = 256, message = "Use at most 72 characters.") String password,
            @NotEmpty(message = "Choose at least one role") Set<@NotNull AppRole> roles) { }
    public record RolesRequest(@NotEmpty(message = "Choose at least one role") Set<@NotNull AppRole> roles) { }
    public record EnabledRequest(@NotNull Boolean enabled) { }
    public record PasswordRequest(
            @NotNull(message = "Enter a password") @Size(max = 256, message = "Use at most 72 characters.") String password) { }
    public record AccountResponse(Long id, String email, Set<AppRole> roles) { }
    public record OrganizerAssignment(@NotNull @Positive Long userId, @NotNull @Positive Long tournamentId) { }
    public record TeamAssignment(@NotNull @Positive Long userId, @NotNull @Positive Long teamId) { }
}
