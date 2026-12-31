# Life OS

A personal operating system for running your own life from one place: tasks and projects, habits, journal, goals, reviews, finance, health, learning, career and self-knowledge. Built with Next.js 14, TypeScript, Tailwind and Supabase, with optional Gemini (food photo) and Google Calendar integrations.

The UI is bilingual (Indonesian by default, English available in Settings).

## Modules

| Module | Route | What it does |
|--------|-------|--------------|
| Home (Beranda) | `/` | One day at a glance: tasks, habits, events, journal, money, health, goal targets, and items that need attention |
| Tasks | `/tasks` (+ `calendar`, `projects`, `inbox`) | Tasks, calendar with Google events, projects with milestones, inbox notes |
| Habits | `/habits` (+ `calendar`, `stats`) | Daily check-off, calendar, streaks and statistics |
| Journal | `/journal` (+ `archive`) | Two-minute daily entry; details and up to three daily principles in turn are optional |
| Goals | `/goals` (+ `library`, `compass`, `review`) | This year's goals with period targets, goal library, vision and mission |
| Reviews (Evaluasi) | `/reviews` (+ `lessons`, `history`) | Weekly to yearly reviews, lessons learned |
| Finance | `/finance` (+ `transactions`, `accounts`, `budget`, `savings`, `wishlist`) | Transactions, accounts, assets and debts, budgets, savings, wishlist |
| Health | `/health` (+ `nutrition`, `workout`, `body`) | Meals (with AI photo), workouts, body measurements |
| Learning | `/learning` (+ `paths`, `sessions`, `reading`, `dictionary`) | Weekly schedule, learning paths, sessions, reading list, dictionary with flashcards |
| Career (Karier) | `/work` (+ `roadmap`, `notes`) | Job applications board, career roadmap, work notes |
| Self (Diri) | `/self` (+ `about`, `assessments`, `feedback`, `principles`, `decisions`) | Self profile, About me (Markdown export), self-assessments, 360 feedback via a shareable link (`/f/[token]`), principles, decisions |
| Settings | `/settings` | Theme, language, account, Google integration, backup and restore, CSV export |

Old routes redirect to their new place (see `next.config.mjs`). What changed in the redesign: [docs/CHANGELOG-REDESIGN.md](docs/CHANGELOG-REDESIGN.md).

## Quick start

Requirements: Node.js 18+ and a Supabase project.

```bash
npm install
# create .env.local (see below)
npm run dev
```

Open http://localhost:3000 and sign in or register with email and password. Without Supabase keys the app runs in **local mode**: no sign-in, data stays in this browser.

### Environment variables

Create `.env.local` in the project root:

```env
# Required
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...

# Optional: food photo analysis (server-side only, never prefix with NEXT_PUBLIC_)
GEMINI_API_KEY=

# Optional: Google Calendar (see docs/google-calendar-setup.md)
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
```

`.env*` files are git-ignored. Never commit real keys.

### Database

Run every file in [supabase/migrations/](supabase/migrations/) **in numeric order** (`001` → `037`) in the Supabase SQL Editor. Later migrations depend on earlier ones. Before `028`–`030` on an existing database, download a backup from Settings › Data: `028` copies every table to the `backup_20261202` schema, `029` adds the v2 schema and `030` moves the old data into it. `supabase/restore/restore_20261202.sql` puts everything back from that copy. `031` only adds the iPhone Shortcut token table and its functions (Settings › iPhone Shortcut). `036` only adds the quick capture token table and its functions (Settings › Quick capture from iPhone). `037` only adds the two tables of recurring transactions (Money › Recurring).

Step-by-step guides (in Indonesian):

- [docs/supabase-setup.md](docs/supabase-setup.md): creating the project, getting keys, verifying tables
- [docs/google-calendar-setup.md](docs/google-calendar-setup.md): OAuth client and API key for Calendar

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Start the dev server on port 3000 |
| `npm run build` / `npm run start` | Production build and serve |
| `npm run check` | Lint, typecheck and build |
| `npm run lint` / `npm run typecheck` | One check on its own |
| `npm run test:migration` | Run all migrations on PGlite and check that old data survives |
| `npm run test:shortcut` | Run migration 031 on PGlite and check the iPhone Shortcut token and habit functions |
| `npm run test:capture` | Run migration 036 on PGlite and check the iPhone quick capture token, limits and duplicates |
| `npm run test:recurring` | Run migration 037 on PGlite and check the drafts of recurring transactions |
| `npm run gen:types` | Regenerate `src/lib/supabase/types.ts` from the migrations |

## Project layout

```
src/
  app/                   App Router pages, one folder per module
    api/analyze-food/    Gemini food photo analysis (auth + rate limited)
    f/[token]/           Public feedback form
    dev/                 Component catalog and sign-in preview (dev only)
  components/ui/         The design system components
  components/<module>/   Sheets and parts of one module
  lib/
    auth.tsx             Session and sign-in
    data/                Table stores, Supabase/local adapters, local data migration
    data/tables/         One file per area: store, schema, labels, helpers
    i18n/                Indonesian (id) and English (en) strings
    google/              Google Calendar read and sync
    date.ts, format.ts   Dates, numbers and money in the reader's locale
  styles/tokens.css      Design tokens (light and dark)
supabase/migrations/     SQL schema, applied in order
supabase/restore/        Restore script for the pre-v2 copy
docs/                    Design system, redesign plan, changelog, setup guides
```

Design rules: [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md). Notes for coding agents: [CLAUDE.md](CLAUDE.md).

## Security notes

- Data is protected by Supabase row-level security: each user can only read and write their own rows. Keep RLS on in production.
- The anonymous feedback flow goes through `SECURITY DEFINER` RPC functions that require the exact token; there are no anonymous table policies.
- The API route that calls Gemini requires a valid Supabase session (`Authorization: Bearer <jwt>`) and is rate limited per user. The limiter is in-memory per instance, so it is best-effort on serverless hosts.
- Security headers (CSP `frame-ancestors`, HSTS, `nosniff`, Referrer/Permissions policy) are set in [next.config.mjs](next.config.mjs).
- Consider disabling public sign-ups in Supabase (Authentication → Providers) if the app is only for you.

## Deployment

The app deploys as a standard Next.js project (for example on Vercel). Set the same environment variables in the host's project settings and make sure all migrations have been run against the production database.

## Development tools

- `.claude/skills/`: agent skills used for development with Claude Code
