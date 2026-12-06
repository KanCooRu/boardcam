-- Attendance is paid from the days the server saw an account (one row per Korean day), not from device calendars.
CREATE TABLE player_visits (
 owner TEXT NOT NULL,
 day TEXT NOT NULL,
 PRIMARY KEY(owner,day)
);
--> statement-breakpoint
-- The first day the server recorded, and whether the account already had a save then
-- (such accounts may carry a few earlier unclaimed attendance days over once).
CREATE TABLE player_visit_origin (
 owner TEXT PRIMARY KEY NOT NULL,
 first_day TEXT NOT NULL,
 legacy INTEGER NOT NULL DEFAULT 0
);
