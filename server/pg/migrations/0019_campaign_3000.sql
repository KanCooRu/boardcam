-- Ten difficulties: the campaign ends at stage 3,000 (Celestial), so the ranking's stage check moves from 2,700 to 3,000.
-- (The game's SQLite file rebuilds the table for this; PostgreSQL changes the check in place.)
ALTER TABLE ranked_progress DROP CONSTRAINT IF EXISTS ranked_progress_stage_check;
ALTER TABLE ranked_progress ADD CONSTRAINT ranked_progress_stage_check CHECK(stage BETWEEN 0 AND 3000);
