# Life OS

This is a personal life-management app built with Next.js 14 (App Router), TypeScript, Tailwind and Supabase. It has one owner, and that owner's data comes first.

## Rules

- **Never lose data.** Before changing a table, a column or a localStorage format, back it up and write a migration that moves the old data. Cloud data uses SQL migrations (see `028_backup_before_v2.sql`). Browser data uses a step in `src/lib/data/localMigration.ts`, which copies old keys to `lifeos:backup:<iso>` first.
- **Don't remove features without the owner's approval.** When features are merged, move their data into the replacement.
- **Don't guess.** If behavior, data or intent is unclear, read the code or ask.
- Keep commits small: one module or one concern each. Stage files by explicit path; never use `git commit -a`. Leave `.vscode/settings.json` and `PR_DESCRIPTION.md` alone.
- The UI language is Indonesian by default, with English complete. Reports to the owner are in Indonesian.
- Never send personal data to outside services. The only exception is the food photo sent to Gemini (`/api/analyze-food`), and only when the owner asks for it.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server. Without `.env.local` the app runs in **local mode**: data is kept in this browser and there is no sign-in. |
| `npm run check` | Lint, typecheck and build. All three must pass before committing. |
| `npm run typecheck` / `npm run lint` | Run one check on its own. |
| `npm run test:migration` | Runs migrations 001–030 on PGlite and checks that the old data survives. |
| `npm run test:shortcut` | Tests migration 031 (iPhone Shortcut token and habit functions) on PGlite. |
| `npm run test:capture` | Tests migration 036 (iPhone quick capture: its token, limits, duplicates) and its undo on PGlite. |
| `npm run test:recurring` | Tests migration 037 (recurring transactions), its undo, and the drafts: month ends, missed dates, duplicates, installments. |
| `npm run test:automation` | Tests migration 032 (automatic finance recording) and the parser on PGlite. |
| `npm run test:google` | Tests migration 034 (Google Calendar connection kept on the server) on PGlite. |
| `npm run test:principles` | Tests migration 035 (schedule of a principle) and its undo on PGlite. |
| `npm run test:logic` | Tests the numbers shown on more than one page (budget, habits, finished tasks, what needs attention), search, quick capture and the Tentang Saya export. |
| `npm run test:backup` | Tests backup and restore on PGlite, and that every table is backed up or left out on purpose. |
| `npm run gen:types` | Regenerates `src/lib/supabase/types.ts` from the migrations. |

To see every UI component, open `/dev/ui` (dev only). The sign-in screen is at `/dev/login`.

## Layout

```
src/app/<module>/…            One folder per module: tasks, habits, journal, goals, reviews, finance, health, learning, work (Karier), self (Diri), settings
src/app/f/[token]/            Public feedback form (no sign-in)
src/app/api/analyze-food/     Gemini food photo analysis (signed in, rate limited)
src/app/api/shortcut/habits/  iPhone Shortcut: list and check habits with a personal token (migration 031)
src/app/api/shortcut/capture/ iPhone Shortcut: add one Inbox note with its own token, which reads nothing (migration 036)
src/app/api/finance/ingest/   Automatic finance recording: bank emails (Apps Script) and Android notifications (migration 032, docs/finance-automation/)
src/components/ui/            The only base components (see docs/DESIGN-SYSTEM.md)
src/components/<module>/      Sheets and parts for one module
src/lib/auth.tsx              Session, sign in/out, users row before any write
src/lib/data/store.ts         createTableStore + useTable: one cached store per table
src/lib/data/adapter.ts       Supabase adapter or local adapter (lifeos:local:<table>)
src/lib/data/tables/*.ts      Each table's store, zod schema, labels and helpers
src/lib/data/useTableActions  add/update/remove with toasts; remove has Undo (6 s)
src/lib/i18n/{id,en}.ts       All UI text; TranslationKey is checked by the compiler
src/lib/date.ts, format.ts    Local dates (never toISOString().slice), numbers, money
src/lib/navigation.ts         Modules, groups, bottom bar
src/lib/data/tables/recurring.ts  Recurring schedules and the drafts they give; drafts are worked out, never stored
src/lib/search.ts             What global search (Ctrl/Cmd+K) looks in and where a result opens; a new kind of item goes here
src/lib/capture.ts            Reads one line in Quick add as a draft transaction, task or note (rules only, on the device)
src/lib/about.ts              Sections of Tentang Saya and its Markdown export; private sections are off on every visit
src/lib/areas.ts              Label and icon of each life area, shared by habits, projects and goals (stored values differ)
supabase/migrations/          SQL, run in numeric order
```

## How things are done here

- **Data:**
  - Read with `useTable(xStore)`, which returns `{ items, status, error }`.
  - Write with `useTableActions(xStore)`.
  - Store filters are equality only, so anything else is filtered in memory.
  - Child tables without `user_id` are listed in `CHILD_TABLES` in `adapter.ts`.
  - Cascades in local mode use `store.onWrite`.
- **Every page** handles four states: loading (`Skeleton`), error (`ErrorState` with retry), empty (`EmptyState`) and filled.
- **Forms:**
  - Use `Sheet`, then `Field`, then the control.
  - Don't pass `id` to controls; `Field` provides it.
  - Validate with the table's zod schema and show errors under the field.
- **Deleting:** use `remove(id, message)`, which gives an undo toast. Use `ConfirmDialog` only when the delete also removes dependent data.
- **Text:**
  - Every string goes through `t('key')`.
  - Add keys to both `id.ts` and `en.ts`.
  - Use no forms of address where possible.
  - Use the glossary in `docs/DESIGN-SYSTEM.md`.
- **Styling:**
  - Use tokens only (`bg-surface`, `text-fg-muted`, `text-primary-text`, …).
  - Lime (`bg-accent`) is a fill, gradient or glow, with `text-accent-fg` on it; never lime text or icons on a light background. `font-display` (Outfit) is for page titles and large numbers only.
- **Motion:** Lenis (smooth scroll) and GSAP ScrollTrigger (cards reveal; `Card` and `List` carry `data-reveal`) live in `src/components/motion/`. Component animation uses Motion: `m.*` from `motion/react`, never `motion.*`. Everything must still work with the OS reduce-motion setting.
  - ESLint rejects raw Tailwind colors, `text-[13px]`, `alert`/`confirm`, locale ternaries and `toISOString().slice`.
  - Don't add global CSS classes.
- **Remembered UI state:** use `usePersistentState(key, initial, allowed)`, stored under `lifeos:ui:<key>`.
- **Testing:** after a UI change, check the page at 375 px and 1280 px in light and dark mode, with no horizontal scroll and no serious axe violations.

## Further reading

- `docs/DESIGN-SYSTEM.md`: tokens, components, interaction patterns, glossary
- `docs/REDESIGN-PLAN.md`: decisions behind the redesign, data plan and route mapping
- `docs/CHANGELOG-REDESIGN.md`: what changed in the redesign
- `docs/supabase-setup.md`, `docs/google-calendar-setup.md`: setup
