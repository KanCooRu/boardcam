-- Guild overhaul: shared guild experience, member roles, contribution and the 24-hour rejoin wait.
ALTER TABLE chat_guilds ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE chat_members ADD COLUMN role TEXT NOT NULL DEFAULT 'member';
--> statement-breakpoint
ALTER TABLE chat_members ADD COLUMN contribution INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE chat_members ADD COLUMN joined_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE chat_members ADD COLUMN left_at INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE chat_members SET role='leader' WHERE guild_key IS NOT NULL AND owner IN (SELECT founder FROM chat_guilds WHERE guild_key=chat_members.guild_key);
--> statement-breakpoint
UPDATE chat_members SET role='leader' WHERE owner IN (SELECT MIN(m.owner) FROM chat_members m WHERE m.guild_key IS NOT NULL GROUP BY m.guild_key HAVING SUM(CASE WHEN m.role='leader' THEN 1 ELSE 0 END)=0);
--> statement-breakpoint
CREATE INDEX chat_members_role ON chat_members(guild_key,role);
