-- Adds stadium coordinates for weather forecasts.
-- Apply manually BEFORE deploying the backend version that contains Stadium.latitude/longitude:
-- spring.jpa.hibernate.ddl-auto=validate stops the application from starting if these columns are missing.
-- Existing stadiums keep NULL coordinates and simply show no forecast until a location is saved.
-- The script runs in one transaction and can be re-run safely.

BEGIN;

ALTER TABLE stadium
    ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- PostgreSQL has no "ADD CONSTRAINT IF NOT EXISTS", so drop-then-add keeps the script re-runnable.
ALTER TABLE stadium
    DROP CONSTRAINT IF EXISTS ck_stadium_latitude_range,
    DROP CONSTRAINT IF EXISTS ck_stadium_longitude_range,
    DROP CONSTRAINT IF EXISTS ck_stadium_coordinates_pair,
    ADD CONSTRAINT ck_stadium_latitude_range CHECK (latitude BETWEEN -90 AND 90),
    ADD CONSTRAINT ck_stadium_longitude_range CHECK (longitude BETWEEN -180 AND 180),
    ADD CONSTRAINT ck_stadium_coordinates_pair CHECK ((latitude IS NULL) = (longitude IS NULL));

COMMIT;
