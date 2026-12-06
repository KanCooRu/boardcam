-- Kept by the host: accounts the operator has closed. A row here makes every /api request of that account
-- answer 403 within a minute, whatever sign-in it still holds.
--   INSERT INTO host_bans VALUES ('fb:<user id>', 'reason', (extract(epoch from now())*1000)::bigint);
--   DELETE FROM host_bans WHERE owner='fb:<user id>';
CREATE TABLE host_bans (
 owner TEXT PRIMARY KEY,
 reason TEXT,
 banned_at BIGINT NOT NULL
);
