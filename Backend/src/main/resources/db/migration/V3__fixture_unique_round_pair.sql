-- FixtureRepository.insertPendingIfAbsent uses
--   ON CONFLICT (tournament_id, round_number, LEAST(team1_id, team2_id), GREATEST(team1_id, team2_id))
-- PostgreSQL rejects that statement unless a unique index with exactly these expressions exists.
-- Apply manually (this project does not run migrations automatically).
--
-- Before applying, confirm no duplicate fixtures exist; this query must return zero rows:
--   SELECT tournament_id, round_number, LEAST(team1_id, team2_id), GREATEST(team1_id, team2_id), COUNT(*)
--   FROM fixture
--   GROUP BY 1, 2, 3, 4
--   HAVING COUNT(*) > 1;
--
-- If "\d fixture" already lists an equivalent unique index, skip this script.

CREATE UNIQUE INDEX IF NOT EXISTS uq_fixture_tournament_round_pair
    ON fixture (tournament_id, round_number, LEAST(team1_id, team2_id), GREATEST(team1_id, team2_id));
