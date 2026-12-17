# Supabase migration history restoration — 2026-12-17

## Problem

The Supabase GitHub integration failed with:

> Remote migration versions not found in local migrations directory.

Production (`zkymvqrmbabngsqblyye`, branch `main`) recorded 100 migrations in
`supabase_migrations.schema_migrations`, while `supabase/migrations/` in this
repository contained 97 files.

## Missing recorded versions restored

- `20261215150816_daily_app_checkin_v1.sql` — 5,167 characters, MD5 `49f51aa8c011c6dc4e3019802304da44`
- `20261215152150_family_bridge.sql` — 16,614 characters, MD5 `5d99c3f5875264c6403f527a28646d7c`
- `20261217154500_native_share_reward_gated_20261217.sql` — 7,071 characters, MD5 `7341d65842cb5db568c909dac1e5e640`

Each file was restored byte-for-byte from the SQL recorded in the production
migration journal and verified by character length and MD5 before commit.

## Safety

These versions are already recorded as applied in production. Restoring their
files aligns local history with remote history; it does not re-run them in
production. No SQL was executed against Supabase for this restoration, and
`supabase migration repair` was not used.
