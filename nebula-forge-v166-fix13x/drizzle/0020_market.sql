-- Starlight Market (2026-12): weapons and named armour sold between players for gold.
-- A listing row holds the item while it is on sale; the seller's record no longer has it. Every change of a
-- row is written in the same transaction as the record of the player who caused it, and only from the state
-- the change expects ('open' and not yet settled), so an item is never in two places and a sale is paid once.
CREATE TABLE market_listings (
 id TEXT PRIMARY KEY NOT NULL,
 seller TEXT NOT NULL REFERENCES nicknames(owner),
 item_id TEXT NOT NULL,
 item TEXT NOT NULL,
 kind INTEGER NOT NULL CHECK(kind IN (0,1)),
 job TEXT NOT NULL,
 slot INTEGER NOT NULL,
 grade INTEGER NOT NULL,
 plus INTEGER NOT NULL,
 tier INTEGER NOT NULL,
 named TEXT NOT NULL,
 colors TEXT NOT NULL,
 base INTEGER NOT NULL CHECK(base>0),
 price INTEGER NOT NULL CHECK(price>0),
 listed_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','sold','returned')),
 buyer TEXT,
 sold_at INTEGER,
 settled INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX market_open_item ON market_listings(item_id) WHERE status='open';
--> statement-breakpoint
CREATE INDEX market_browse ON market_listings(status,kind,job,grade,expires_at);
--> statement-breakpoint
CREATE INDEX market_seller ON market_listings(seller,status,settled);
--> statement-breakpoint
CREATE INDEX market_prices ON market_listings(kind,job,slot,grade,named,sold_at);
--> statement-breakpoint
-- Every listing, sale, return and payout. flag marks a sale worth a look: the same two accounts trading
-- again and again ('pair'), or a price at the edge of the allowed range ('edge').
CREATE TABLE market_log (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 listing TEXT NOT NULL,
 event TEXT NOT NULL,
 actor TEXT NOT NULL,
 other TEXT,
 price INTEGER,
 base INTEGER,
 flag TEXT,
 at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX market_log_pair ON market_log(actor,other,at);
--> statement-breakpoint
CREATE INDEX market_log_flag ON market_log(flag,at);
--> statement-breakpoint
-- Stays empty. A guard row is inserted only when a market write changed a different number of listings than
-- the command expected; its CHECK then fails and the whole transaction, the player's record included, rolls back.
CREATE TABLE market_checks (
 want INTEGER NOT NULL,
 got INTEGER NOT NULL,
 CHECK(got=want)
);
