-- Arena board (2026-12): the rating a duel settles is also kept where it can be ranked. The save's own ledger
-- (economyClaims.arenaRecord) stays the record the rules read; this row follows it in the same write.
-- reached_at is when the knight arrived at the current rating: between equal ratings the earlier one ranks higher.
CREATE TABLE arena_ratings (
 owner TEXT PRIMARY KEY NOT NULL REFERENCES nicknames(owner),
 rating INTEGER NOT NULL CHECK(rating>=0),
 wins INTEGER NOT NULL DEFAULT 0 CHECK(wins>=0),
 losses INTEGER NOT NULL DEFAULT 0 CHECK(losses>=0),
 reached_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX arena_ratings_order ON arena_ratings(rating DESC,reached_at);
