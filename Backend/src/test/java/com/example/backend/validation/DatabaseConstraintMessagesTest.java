package com.example.backend.validation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.SQLException;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class DatabaseConstraintMessagesTest {

    // The production failure: PostgreSQL's chk_match_config_dls rejected 0 minimum DLS overs.
    @Test
    void namesTheFieldForTheDlsCheckFromThePostgresMessage() {
        DataIntegrityViolationException exception = new DataIntegrityViolationException("could not execute statement",
            new SQLException("ERROR: new row for relation \"match_configuration\" violates check constraint "
                + "\"chk_match_config_dls\""));

        DatabaseConstraintMessages.Known known = DatabaseConstraintMessages.describe(exception).orElseThrow();

        assertEquals("minOversForDls", known.field());
        assertEquals("Minimum overs for DLS must be greater than zero. Leave empty if DLS is not used.", known.message());
        assertEquals(false, known.conflict());
    }

    @Test
    void readsTheConstraintNameFromHibernateAndTreatsUniqueKeysAsConflicts() {
        DataIntegrityViolationException exception = new DataIntegrityViolationException("duplicate",
            new org.hibernate.exception.ConstraintViolationException("duplicate key", new SQLException("duplicate key"),
                "public.UQ_VENUE_TRAVEL_PAIR"));

        DatabaseConstraintMessages.Known known = DatabaseConstraintMessages.describe(exception).orElseThrow();

        assertEquals(null, known.field());
        assertTrue(known.conflict());
    }

    // Every CHECK and UNIQUE constraint exported from the production database has a plain message, except two
    // that requests cannot break: the role list (only values the code writes) and uq_team_id_tournament
    // (team_id is already the primary key; the key exists so fixtures can reference team and tournament together).
    @Test
    void mapsEveryProductionCheckAndUniqueConstraint() throws Exception {
        List<String> names = ProductionConstraintsDatabaseIntegrationTest.productionCheckAndUniqueNames();
        assertEquals(37, names.size());
        List<String> unmapped = names.stream()
            .filter(name -> DatabaseConstraintMessages.describe(new DataIntegrityViolationException("x",
                new SQLException("violates check constraint \"" + name + "\""))).isEmpty())
            .toList();
        assertEquals(List.of("app_user_role_role_check", "uq_team_id_tournament"), unmapped);
    }

    @Test
    void leavesUnknownConstraintsToTheGenericMessage() {
        assertTrue(DatabaseConstraintMessages.describe(new DataIntegrityViolationException("x",
            new SQLException("violates check constraint \"some_other_check\""))).isEmpty());
    }

    @Test
    void labelsRequestFieldsForMessages() {
        assertEquals("Overs per innings", RequestProblems.label("oversPerInnings"));
        assertEquals("Team 1 score", RequestProblems.label("team1Score"));
        assertEquals("Start time", RequestProblems.label("windows[0].startTime"));
    }
}
