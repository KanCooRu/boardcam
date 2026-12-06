-- Starlight Market (2026-12): weapons and named armour sold between players for gold. Same tables as the
-- game's drizzle/0020_market.sql. A listing row holds the item while it is on sale; every change of a row is
-- written in the same transaction as the record of the player who caused it, and only from the state the
-- change expects, so an item is never in two places and a sale is paid once.
CREATE TABLE market_listings (
 id TEXT PRIMARY KEY NOT NULL,
 seller TEXT NOT NULL REFERENCES nicknames(owner),
 item_id TEXT NOT NULL,
 item TEXT NOT NULL,
 kind BIGINT NOT NULL CHECK(kind IN (0,1)),
 job TEXT NOT NULL,
 slot BIGINT NOT NULL,
 grade BIGINT NOT NULL,
 plus BIGINT NOT NULL,
 tier BIGINT NOT NULL,
 named TEXT NOT NULL,
 colors TEXT NOT NULL,
 base BIGINT NOT NULL CHECK(base>0),
 price BIGINT NOT NULL CHECK(price>0),
 listed_at BIGINT NOT NULL,
 expires_at BIGINT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','sold','returned')),
 buyer TEXT,
 sold_at BIGINT,
 settled BIGINT NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX market_open_item ON market_listings(item_id) WHERE status='open';
CREATE INDEX market_browse ON market_listings(status,kind,job,grade,expires_at);
CREATE INDEX market_seller ON market_listings(seller,status,settled);
CREATE INDEX market_prices ON market_listings(kind,job,slot,grade,named,sold_at);
-- Every listing, sale, return and payout; flag marks a sale worth a look ('pair' or 'edge').
--   SELECT * FROM market_log WHERE flag IS NOT NULL ORDER BY at DESC LIMIT 100;
CREATE TABLE market_log (
 id BIGSERIAL PRIMARY KEY,
 listing TEXT NOT NULL,
 event TEXT NOT NULL,
 actor TEXT NOT NULL,
 other TEXT,
 price BIGINT,
 base BIGINT,
 flag TEXT,
 at BIGINT NOT NULL
);
CREATE INDEX market_log_pair ON market_log(actor,other,at);
CREATE INDEX market_log_flag ON market_log(flag,at);
-- Stays empty: a guard row is inserted only when a market write changed a different number of listings than
-- expected, and its CHECK then rolls the whole transaction back.
CREATE TABLE market_checks (
 want BIGINT NOT NULL,
 got BIGINT NOT NULL,
 CHECK(got=want)
);
