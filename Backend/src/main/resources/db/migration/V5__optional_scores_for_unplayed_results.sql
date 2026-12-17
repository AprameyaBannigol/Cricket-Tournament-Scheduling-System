-- Abandoned and no-result matches may be saved without scores.
-- Apply manually (this project does not run migrations automatically), after V1-V4.
-- Until it is applied, saving an abandoned or no-result match without scores fails with
-- "The change conflicts with existing data"; everything else keeps working.

BEGIN;

ALTER TABLE match_result
    ALTER COLUMN team1_score DROP NOT NULL,
    ALTER COLUMN team1_overs DROP NOT NULL,
    ALTER COLUMN team2_score DROP NOT NULL,
    ALTER COLUMN team2_overs DROP NOT NULL;

-- Earlier versions of the app forced 0/0 in 0 overs for matches that were never played.
-- Those placeholder innings become "no score". Real partial scores are left alone.
UPDATE match_result
SET team1_score = NULL, team1_wickets = NULL, team1_overs = NULL
WHERE result_type IN ('ABANDONED', 'NO_RESULT')
  AND team1_score = 0 AND COALESCE(team1_wickets, 0) = 0 AND team1_overs = 0;

UPDATE match_result
SET team2_score = NULL, team2_wickets = NULL, team2_overs = NULL
WHERE result_type IN ('ABANDONED', 'NO_RESULT')
  AND team2_score = 0 AND COALESCE(team2_wickets, 0) = 0 AND team2_overs = 0;

COMMIT;
