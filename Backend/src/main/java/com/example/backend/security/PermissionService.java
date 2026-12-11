package com.example.backend.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Component("permissions")
public class PermissionService {
    private final AppUserRepository users;
    private final JdbcTemplate jdbc;

    public PermissionService(AppUserRepository users, JdbcTemplate jdbc) {
        this.users = users;
        this.jdbc = jdbc;
    }

    // ADMIN can manage any tournament; ORGANIZER must have its database assignment.
    public boolean canManageTournament(Authentication authentication, Long tournamentId) {
        if (authentication == null || !authentication.isAuthenticated()) return false;
        return hasRole(authentication, AppRole.ADMIN)
                || hasRole(authentication, AppRole.ORGANIZER) && isAssigned(authentication,
                    "select 1 from organizer_tournament_assignment where user_id=? and tournament_id=?",
                    tournamentId);
    }

    // Checks ADMIN access, organizer tournament ownership, or a manager's team assignment.
    public boolean canManageTeam(Authentication authentication, Long teamId) {
        if (authentication == null || !authentication.isAuthenticated()) return false;
        if (hasRole(authentication, AppRole.ADMIN)) return true;
        if (hasRole(authentication, AppRole.ORGANIZER)) {
            return isAssigned(authentication,
                    "select 1 from team t join organizer_tournament_assignment a on a.tournament_id=t.tournament_id where a.user_id=? and t.team_id=?",
                    teamId);
        }
        return hasRole(authentication, AppRole.TEAM_MANAGER) && isAssigned(authentication,
                "select 1 from team_manager_assignment where user_id=? and team_id=?", teamId);
    }

    public boolean canManageTournamentOrTeam(Authentication authentication, Long tournamentId, Long teamId) {
        return canManageTournament(authentication, tournamentId)
                || canManageTeam(authentication, teamId) && rowExists(
                    "select 1 from team where team_id=? and tournament_id=?", teamId, tournamentId);
    }

    public boolean canManageSchedulingResource(Authentication authentication, Long tournamentId,
            String resourceType, Long resourceId) {
        if (canManageTournament(authentication, tournamentId)) return true;
        boolean isTeam = "team".equalsIgnoreCase(resourceType) || "teams".equalsIgnoreCase(resourceType);
        return isTeam && hasRole(authentication, AppRole.TEAM_MANAGER) && isAssigned(authentication,
                "select 1 from team_manager_assignment a join team t on t.team_id=a.team_id where a.user_id=? and a.team_id=? and t.tournament_id=?",
                resourceId, tournamentId);
    }

    // Limits team managers to fixtures involving one of their assigned teams.
    public boolean canManageFixture(Authentication authentication, Long tournamentId, Long fixtureId) {
        if (canManageTournament(authentication, tournamentId)) return true;
        return hasRole(authentication, AppRole.TEAM_MANAGER) && isAssigned(authentication,
                "select 1 from fixture f join team_manager_assignment a on a.team_id=f.team1_id or a.team_id=f.team2_id where a.user_id=? and f.fixture_id=? and f.tournament_id=?",
                fixtureId, tournamentId);
    }

    public void assignOrganizer(Long userId, Long tournamentId) {
        jdbc.update("insert into organizer_tournament_assignment(user_id,tournament_id) values (?,?) on conflict do nothing", userId, tournamentId);
    }

    public List<Long> assignedTournamentIds(Authentication authentication) {
        Long id = userIdFor(authentication);
        if (id == null) return List.of();
        return jdbc.queryForList(
                "select tournament_id from organizer_tournament_assignment where user_id=? order by tournament_id",
                Long.class, id);
    }

    public List<Long> assignedTeamIds(Authentication authentication) {
        Long id = userIdFor(authentication);
        if (id == null) return List.of();
        return jdbc.queryForList(
                "select team_id from team_manager_assignment where user_id=? order by team_id",
                Long.class, id);
    }

    public List<Long> assignedFixtureIds(Authentication authentication, Long tournamentId) {
        Long id = userIdFor(authentication);
        if (id == null || tournamentId == null) return List.of();
        return jdbc.queryForList(
                "select distinct f.fixture_id from fixture f join team_manager_assignment a on (a.team_id=f.team1_id or a.team_id=f.team2_id) where a.user_id=? and f.tournament_id=? order by f.fixture_id",
                Long.class, id, tournamentId);
    }

    public boolean hasRole(Authentication authentication, AppRole role) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_" + role.name()));
    }

    public Long userIdFor(Authentication authentication) {
        return users.findByEmailIgnoreCase(authentication.getName()).map(AppUser::getId).orElse(null);
    }

    // The query must take the user ID as its first parameter, followed by the resource IDs.
    private boolean isAssigned(Authentication authentication, String query, Object... resourceIds) {
        Long userId = userIdFor(authentication);
        if (userId == null) return false;
        List<Object> parameters = new ArrayList<>(List.of(userId));
        parameters.addAll(Arrays.asList(resourceIds));
        return rowExists(query, parameters.toArray());
    }

    private boolean rowExists(String query, Object... parameters) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject("select exists(" + query + ")", Boolean.class, parameters));
    }
}
