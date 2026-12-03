# Supabase migration history reconciliation — 2026-12-03

## Reason for the recovery

The Supabase integration reported `Remote migration versions not found in local migrations directory` on main commit `911cb466168c72b898a36cac19c0769b84ed06a2`. The same error was present on its preceding main commits. The browser presentation release changed no files under `supabase/`.

The production project `zkymvqrmbabngsqblyye` reported 96 applied versions in `supabase_migrations.schema_migrations`; source contained 91 canonical versions. The five missing records were already applied on December 2, 2026.

## Recovered sources

Each file below is the exact UTF-8 content of its record's single `statements[1]` value. Original versions, names, line endings and final-newline state are preserved. No comments, wrappers or additional statements were inserted into the recovered SQL.

| Canonical file | Recorded SQL strings | Bytes / characters | Server-recorded source MD5 |
| --- | ---: | ---: | --- |
| `20261202002231_play_lifetime_adfree.sql` | 1 | 5,340 / 5,340 | `e002860d0c6d160faa674cb27cff4c3d` |
| `20261202091121_native_account_center.sql` | 1 | 10,976 / 10,976 | `79d8495c5e038458ea7fab2301765fed` |
| `20261202091749_mark_refunded_lifetime_history.sql` | 1 | 683 / 683 | `d79d387215d7fb23952dedfa2e487e21` |
| `20261202112901_native_profile_avatar_and_preferred_name.sql` | 1 | 3,997 / 3,997 | `0b8d2367943e096af9c42725243ca75a` |
| `20261202114851_subscriber_discovery_preferences.sql` | 1 | 2,473 / 2,473 | `b58c79e3fac13c4e8ab1d4cc7c0965c2` |

All five files belong in `supabase/migrations/`. The checksums and lengths were obtained directly from the remote history table with a read-only query and compared with the restored bytes. Independent review found no embedded credentials, customer identifiers or actual personal-profile or purchase values.

## Verification checkpoint

- Local and remote version sets both contain 96 unique versions.
- Remote-only versions: zero. Local-only versions: zero. Newly pending migrations: zero.
- All five restored files match the recorded SQL byte counts, character counts and source checksums.
- The prior 91 canonical SQL files and 22 archived SQL files match their existing Git blobs unchanged.
- The historical October recovery record in `supabase/migrations-archive/README.md` remains unchanged; its 78-version count describes that earlier checkpoint.

This repair restores source history evidence. No SQL was replayed, no database objects or data were changed, and no applied-history record was added, removed or relabeled. The SQL includes non-idempotent historical definitions; retaining their already-applied versions is essential. The intended integration result is a no-op database reconciliation because every canonical version is already recorded as applied.

The normal Supabase integration on the corrected main revision must confirm reconciliation. Website deployment and live application checks continue through the existing release workflows.
