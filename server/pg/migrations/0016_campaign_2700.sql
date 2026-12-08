-- Nine difficulties: the campaign ends at stage 2,700, so the ranking's stage check moves from 1,200 to 2,700.
-- (The game's SQLite file rebuilds the table for this; PostgreSQL changes the check in place.)
ALTER TABLE ranked_progress DROP CONSTRAINT IF EXISTS ranked_progress_stage_check;
ALTER TABLE ranked_progress ADD CONSTRAINT ranked_progress_stage_check CHECK(stage BETWEEN 0 AND 2700);
