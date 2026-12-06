-- Ten difficulties: the campaign now ends at stage 3,000 (Celestial), so the ranking's stage check moves from 2,700 to 3,000.
-- SQLite cannot change a CHECK in place, so the table is copied into a new one with the same columns, indexes and triggers.
CREATE TABLE ranked_progress_3000 (
 owner TEXT PRIMARY KEY NOT NULL REFERENCES nicknames(owner),
 job TEXT NOT NULL CHECK (job IN ('warrior','shadow','paladin','mage','archer')),
 power INTEGER NOT NULL CHECK(power>0),
 current_power INTEGER NOT NULL CHECK(current_power>0 AND current_power<=power),
 stage INTEGER NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 3000),
 tower INTEGER NOT NULL DEFAULT 0 CHECK(tower>=0),
 revision INTEGER NOT NULL DEFAULT 1,
 sheet TEXT NOT NULL,
 proof TEXT,
 last_receipt TEXT,
 last_action_at INTEGER NOT NULL
);
--> statement-breakpoint
INSERT INTO ranked_progress_3000(owner,job,power,current_power,stage,tower,revision,sheet,proof,last_receipt,last_action_at)
SELECT owner,job,power,current_power,stage,tower,revision,sheet,proof,last_receipt,last_action_at FROM ranked_progress;
--> statement-breakpoint
DROP TABLE ranked_progress;
--> statement-breakpoint
ALTER TABLE ranked_progress_3000 RENAME TO ranked_progress;
--> statement-breakpoint
CREATE INDEX ranked_progress_power ON ranked_progress(power DESC);
--> statement-breakpoint
CREATE INDEX ranked_progress_stage ON ranked_progress(stage DESC) WHERE stage>0;
--> statement-breakpoint
CREATE INDEX ranked_progress_tower ON ranked_progress(tower DESC) WHERE tower>0;
--> statement-breakpoint
CREATE TRIGGER ranked_guild_score_insert AFTER INSERT ON ranked_progress
BEGIN
 DELETE FROM guild_power_order WHERE guild_key=(SELECT guild_key FROM chat_members WHERE owner=NEW.owner);
 INSERT INTO guild_power_order(guild_key)
 SELECT guild_key FROM chat_members WHERE owner=NEW.owner AND guild_key IS NOT NULL;
END;
--> statement-breakpoint
CREATE TRIGGER ranked_guild_score_update AFTER UPDATE OF current_power ON ranked_progress
WHEN NEW.current_power<>OLD.current_power
BEGIN
 DELETE FROM guild_power_order WHERE guild_key=(SELECT guild_key FROM chat_members WHERE owner=NEW.owner);
 INSERT INTO guild_power_order(guild_key)
 SELECT guild_key FROM chat_members WHERE owner=NEW.owner AND guild_key IS NOT NULL;
END;
