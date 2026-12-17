package com.example.backend.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:adminaccounts;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
    "spring.datasource.driver-class-name=org.h2.Driver",
    "spring.datasource.username=sa",
    "spring.datasource.password=",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "app.security.frontend-origin=http://localhost:5174"
})
@AutoConfigureMockMvc
class AdminAccountManagementTest {
    private static final String STRONG = "Harbour-Lantern-58!";
    private static final String OTHER_STRONG = "Copper-Meadow-Kite-73";

    @Autowired MockMvc mvc;
    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired AdminAccountController controller;

    private AppUser admin;
    private MockHttpSession adminSession;

    @BeforeEach
    void seed() throws Exception {
        jdbc.update("delete from organizer_tournament_assignment");
        jdbc.update("delete from team_manager_assignment");
        jdbc.update("delete from fixture");
        jdbc.update("delete from team");
        jdbc.update("delete from tournament");
        users.deleteAll();
        admin = save("admin", STRONG, AppRole.ADMIN);
        adminSession = login(admin.getEmail(), STRONG, AppRole.ADMIN);
        jdbc.update("insert into tournament(tournament_id,name,status) values (961,'Keep Cup','UPCOMING')");
        jdbc.update("insert into team(team_id,tournament_id,team_name,status) values (971,961,'Keep Team A','ACTIVE')");
        jdbc.update("insert into team(team_id,tournament_id,team_name,status) values (972,961,'Keep Team B','ACTIVE')");
        jdbc.update("insert into fixture(fixture_id,tournament_id,round_number,match_number,team1_id,team2_id,status) values (981,961,1,1,971,972,'COMPLETED')");
    }

    @Test
    void deactivatingEndsSessionsKeepsAssignmentsAndReactivatingRestoresAccess() throws Exception {
        AppUser organizer = save("organizer", STRONG, AppRole.ORGANIZER);
        assignTournament(organizer, 961);
        MockHttpSession organizerSession = login(organizer.getEmail(), STRONG, AppRole.ORGANIZER);

        mvc.perform(admin(put("/api/admin/accounts/{id}/enabled", organizer.getId())).content("{\"enabled\":false}"))
            .andExpect(status().isNoContent()).andExpect(content().string(""));
        mvc.perform(get("/api/auth/me").session(organizerSession)).andExpect(status().isUnauthorized());
        loginExpect(organizer.getEmail(), STRONG, AppRole.ORGANIZER, 401);
        mvc.perform(get("/api/admin/dashboard").session(adminSession))
            .andExpect(jsonPath("$.users[?(@.id==" + organizer.getId() + ")].enabled").value(false))
            .andExpect(jsonPath("$.users[?(@.id==" + organizer.getId() + ")].tournaments[0].tournamentId").value(961));

        mvc.perform(admin(put("/api/admin/accounts/{id}/enabled", organizer.getId())).content("{\"enabled\":true}"))
            .andExpect(status().isNoContent());
        MockHttpSession again = login(organizer.getEmail(), STRONG, AppRole.ORGANIZER);
        mvc.perform(get("/api/organizer/dashboard").session(again)).andExpect(status().isOk());
    }

    @Test
    void administratorsCannotDisableDeleteOrDemoteThemselves() throws Exception {
        mvc.perform(admin(put("/api/admin/accounts/{id}/enabled", admin.getId())).content("{\"enabled\":false}"))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("You can't deactivate your own account."));
        mvc.perform(admin(delete("/api/admin/accounts/{id}", admin.getId())))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.detail").value("You can't delete your own account."));
        mvc.perform(admin(put("/api/admin/accounts/{id}/roles", admin.getId())).content("{\"roles\":[\"VIEWER\"]}"))
            .andExpect(status().isConflict());
        AppUser stillAdmin = users.findById(admin.getId()).orElseThrow();
        assertTrue(stillAdmin.isEnabled());
        assertTrue(stillAdmin.getRoles().contains(AppRole.ADMIN));
        mvc.perform(get("/api/admin/dashboard").session(adminSession)).andExpect(status().isOk());

        // Another administrator can be deactivated while this one stays active.
        AppUser second = save("second-admin", STRONG, AppRole.ADMIN);
        mvc.perform(admin(put("/api/admin/accounts/{id}/enabled", second.getId())).content("{\"enabled\":false}"))
            .andExpect(status().isNoContent());
    }

    @Test
    void theLastActiveAdministratorIsKeptEvenWhenDisabledAdminsExist() {
        // Reproduces the race where two administrators act on each other at once: the acting administrator
        // has just been disabled, so the target is the only active administrator left.
        AppUser disabledAdmin = save("disabled-admin", STRONG, AppRole.ADMIN);
        jdbc.update("update app_user set enabled=false where user_id=?", disabledAdmin.getId());
        var actingAsDisabled = UsernamePasswordAuthenticationToken.authenticated(disabledAdmin.getEmail(), "",
                Set.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        SecurityContextHolder.getContext().setAuthentication(actingAsDisabled);
        try {
            ResponseStatusException disable = assertThrows(ResponseStatusException.class, () ->
                    controller.setEnabled(admin.getId(), new AdminAccountController.EnabledRequest(false), actingAsDisabled));
            assertEquals("At least one active administrator must remain.", disable.getReason());
            assertThrows(ResponseStatusException.class, () -> controller.delete(admin.getId(), actingAsDisabled));
            assertThrows(ResponseStatusException.class, () -> controller.replaceRoles(admin.getId(),
                    new AdminAccountController.RolesRequest(Set.of(AppRole.VIEWER)), actingAsDisabled));
        } finally {
            SecurityContextHolder.clearContext();
        }
        AppUser kept = users.findById(admin.getId()).orElseThrow();
        assertTrue(kept.isEnabled());
        assertTrue(kept.getRoles().contains(AppRole.ADMIN));
    }

    @Test
    void passwordResetFollowsThePolicyAndEndsTheirOtherSessions() throws Exception {
        AppUser viewer = save("viewer", STRONG, AppRole.VIEWER);
        MockHttpSession viewerSession = login(viewer.getEmail(), STRONG, AppRole.VIEWER);

        mvc.perform(admin(put("/api/admin/accounts/{id}/password", viewer.getId())).content("{\"password\":\" " + OTHER_STRONG + "\"}"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.detail").value("Do not start or end the password with a space."));
        mvc.perform(get("/api/auth/me").session(viewerSession)).andExpect(status().isOk());

        mvc.perform(admin(put("/api/admin/accounts/{id}/password", viewer.getId())).content("{\"password\":\"" + OTHER_STRONG + "\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/me").session(viewerSession)).andExpect(status().isUnauthorized());
        loginExpect(viewer.getEmail(), STRONG, AppRole.VIEWER, 401);
        login(viewer.getEmail(), OTHER_STRONG, AppRole.VIEWER);

        // Resetting your own password keeps this session but ends your others.
        MockHttpSession otherAdminSession = login(admin.getEmail(), STRONG, AppRole.ADMIN);
        mvc.perform(admin(put("/api/admin/accounts/{id}/password", admin.getId())).content("{\"password\":\"" + OTHER_STRONG + "\"}"))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/admin/dashboard").session(adminSession)).andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").session(otherAdminSession)).andExpect(status().isUnauthorized());
    }

    @Test
    void deletingRemovesTheAccountAndItsAssignmentsButKeepsTournamentData() throws Exception {
        AppUser both = save("both", STRONG, AppRole.ORGANIZER, AppRole.TEAM_MANAGER);
        assignTournament(both, 961);
        assignTeam(both, 971);
        MockHttpSession session = login(both.getEmail(), STRONG, AppRole.ORGANIZER);

        mvc.perform(admin(delete("/api/admin/accounts/{id}", both.getId())))
            .andExpect(status().isNoContent()).andExpect(content().string(""));
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isUnauthorized());
        assertFalse(users.existsById(both.getId()));
        assertEquals(0, count("select count(*) from organizer_tournament_assignment where user_id=" + both.getId()));
        assertEquals(0, count("select count(*) from team_manager_assignment where user_id=" + both.getId()));
        assertEquals(0, count("select count(*) from app_user_role where user_id=" + both.getId()));
        assertEquals(1, count("select count(*) from tournament where tournament_id=961"));
        assertEquals(2, count("select count(*) from team where tournament_id=961"));
        assertEquals(1, count("select count(*) from fixture where fixture_id=981"));

        mvc.perform(admin(delete("/api/admin/accounts/{id}", both.getId()))).andExpect(status().isNotFound());
    }

    @Test
    void unassigningRemovesOnlyTheLinkAndTheirAccess() throws Exception {
        AppUser organizer = save("organizer", STRONG, AppRole.ORGANIZER);
        AppUser manager = save("manager", STRONG, AppRole.TEAM_MANAGER);
        assignTournament(organizer, 961);
        assignTeam(manager, 971);
        MockHttpSession organizerSession = login(organizer.getEmail(), STRONG, AppRole.ORGANIZER);
        mvc.perform(get("/api/organizer/dashboard").session(organizerSession))
            .andExpect(jsonPath("$.tournaments.length()").value(1));

        mvc.perform(admin(delete("/api/admin/accounts/{id}/tournaments/{t}", organizer.getId(), 961)))
            .andExpect(status().isNoContent());
        mvc.perform(admin(delete("/api/admin/accounts/{id}/teams/{t}", manager.getId(), 971)))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/organizer/dashboard").session(organizerSession))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tournaments.length()").value(0));
        mvc.perform(get("/api/admin/dashboard").session(adminSession))
            .andExpect(jsonPath("$.users[?(@.id==" + organizer.getId() + ")].tournaments.length()").value(0))
            .andExpect(jsonPath("$.users[?(@.id==" + manager.getId() + ")].teams.length()").value(0));
        assertEquals(1, count("select count(*) from tournament where tournament_id=961"));
        assertEquals(1, count("select count(*) from team where team_id=971"));

        mvc.perform(admin(delete("/api/admin/accounts/{id}/tournaments/{t}", organizer.getId(), 961)))
            .andExpect(status().isNotFound()).andExpect(jsonPath("$.detail").value("That account does not manage this tournament."));
        mvc.perform(admin(delete("/api/admin/accounts/{id}/teams/{t}", manager.getId(), 971)))
            .andExpect(status().isNotFound());
    }

    @Test
    void onlyAdministratorsCanManageAccounts() throws Exception {
        AppUser organizer = save("organizer", STRONG, AppRole.ORGANIZER);
        AppUser viewer = save("viewer", STRONG, AppRole.VIEWER);
        assignTournament(organizer, 961);
        MockHttpSession organizerSession = login(organizer.getEmail(), STRONG, AppRole.ORGANIZER);
        MockHttpSession viewerSession = login(viewer.getEmail(), STRONG, AppRole.VIEWER);
        for (MockHttpSession session : new MockHttpSession[] { organizerSession, viewerSession }) {
            mvc.perform(as(session, put("/api/admin/accounts/{id}/enabled", viewer.getId())).content("{\"enabled\":false}"))
                .andExpect(status().isForbidden());
            mvc.perform(as(session, put("/api/admin/accounts/{id}/password", viewer.getId())).content("{\"password\":\"" + OTHER_STRONG + "\"}"))
                .andExpect(status().isForbidden());
            mvc.perform(as(session, delete("/api/admin/accounts/{id}", viewer.getId()))).andExpect(status().isForbidden());
            mvc.perform(as(session, delete("/api/admin/accounts/{id}/tournaments/{t}", organizer.getId(), 961)))
                .andExpect(status().isForbidden());
        }
        mvc.perform(put("/api/admin/accounts/{id}/enabled", viewer.getId()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}"))
            .andExpect(status().isUnauthorized());
        assertTrue(users.findById(viewer.getId()).orElseThrow().isEnabled());
        assertEquals(1, count("select count(*) from organizer_tournament_assignment where user_id=" + organizer.getId()));
    }

    private MockHttpServletRequestBuilder admin(MockHttpServletRequestBuilder request) {
        return as(adminSession, request);
    }

    private static MockHttpServletRequestBuilder as(MockHttpSession session, MockHttpServletRequestBuilder request) {
        return request.session(session).with(csrf()).contentType(MediaType.APPLICATION_JSON);
    }

    private AppUser save(String prefix, String password, AppRole... roles) {
        return users.saveAndFlush(new AppUser(prefix + "-" + UUID.randomUUID() + "@example.org",
                encoder.encode(password), Set.of(roles)));
    }

    private void assignTournament(AppUser user, long tournamentId) {
        jdbc.update("insert into organizer_tournament_assignment(user_id,tournament_id) values (?,?)", user.getId(), tournamentId);
    }

    private void assignTeam(AppUser user, long teamId) {
        jdbc.update("insert into team_manager_assignment(user_id,team_id) values (?,?)", user.getId(), teamId);
    }

    private long count(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }

    private MockHttpSession login(String email, String password, AppRole role) throws Exception {
        MvcResult result = loginExpect(email, password, role, 200);
        return (MockHttpSession) result.getRequest().getSession(false);
    }

    private MvcResult loginExpect(String email, String password, AppRole role, int expectedStatus) throws Exception {
        return mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\",\"selectedRole\":\"" + role.name() + "\"}"))
            .andExpect(status().is(expectedStatus)).andReturn();
    }
}
