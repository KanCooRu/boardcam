Checks for the PostgreSQL layer, sign-in and the host's security rules.

- `auth.test.mjs` — `node auth.test.mjs`. Firebase ID token and guest cookie checks.
- `host.test.mjs` — `node host.test.mjs <game folder>`. Starts the host (guest sign-in, a throw-away SQLite
  file) and checks it from outside: a client's own identity header and forged cookies are ignored, writes from
  another site are refused, pages carry the security headers, development files answer 404, request sizes,
  methods, budgets per player and per address, the ban list, and settings that must stop the host at start.
- `account.test.mjs` — `PG_ADMIN=postgres://... node account.test.mjs`. The operator's account tool
  (`host/account.mjs`) on a real PostgreSQL: find, export, close, put a kept save back, delete.
- `stats.test.mjs` — `PG_ADMIN=postgres://... node stats.test.mjs [game folder]`. The play report (`host/stats.mjs`)
  on accounts with known numbers: visits, return rates by start day, play time, where players stop. With a game
  folder it also checks the report's main quest names against the game's.
- `record.mjs` + `replay.mjs` — proves that PostgreSQL answers every statement the game's own tests send
  exactly as SQLite does. Run after any change to SQL in the game's `dist/server/*.js`:

      # 1. record the game's tests (in the game folder)
      for t in $(grep -l "DatabaseSync\|save-worker-fixture" tests/*.mjs tests/*.cjs | grep -v save-worker-fixture.mjs); do
        NEBULA_RECORD=/tmp/rec/$(basename $t).json node --import <repo>/server/test/record.mjs $t
      done
      # 2. replay on a PostgreSQL where the role may create databases
      PG_ADMIN=postgres://user:pass@127.0.0.1:5432/postgres node replay.mjs <game folder> /tmp/rec/*.json

  It must end with "differences: 0".

  Every file in the game's `drizzle/` folder needs a file of the same name in `../pg/migrations/`
  (the replay stops with "ENOENT" when one is missing).
