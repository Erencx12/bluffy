# BLUFFY

BLUFFY is a private shared space for **Wrick** and **Dia**. Both use independent passcodes to create, review, sign, confirm, dispute, and mutually resolve agreements with a full event history. Either participant can permanently delete a contract.

## Access & rules

- Two predefined accounts only — Wrick and Dia; no public registration.
- First-run setup lets Wrick set a passcode first, then Dia. Passcodes are hashed with `bcryptjs` and sessions use HTTP-only 7-day cookies via Better Auth.
- Both can create, read, and review contracts.
- Only **Wrick** can edit terms on a pending contract.
- Each person can only sign their own side; contracts become live only after both independent signatures exist.
- Either can propose an outcome; the other must confirm or dispute it.
- Disputed outcomes require one proposal and the other participant's agreement.
- A final result is recorded after one person claims a win/loss and the other confirms the opposite; the winner and loser appear on the contract and shared dashboard.
- Contract changes keep an `Event` history timeline. Deleting a contract permanently removes its signatures and event history too.

## Tech stack

- Next.js App Router, React, TypeScript, Tailwind CSS, Framer Motion, Lucide icons
- Prisma ORM with **PostgreSQL (Neon)**
- Better Auth + `bcryptjs`
- Zod validation
- Optional AI drafting via OpenAI-compatible APIs or Anthropic (with a manual 4-field form fallback)

## Local setup

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env`, set `DATABASE_URL` to your Neon PostgreSQL connection string, and set a random 32+ character `BETTER_AUTH_SECRET`.
3. Generate the Prisma client and apply the migration:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```
4. Start the dev server:
   ```bash
   pnpm dev
   ```
   (On Windows if Turbopack hits a symlink permission error, use `pnpm exec next dev --webpack --port 9000`.)

## Deploying on Vercel

1. Import this repo into Vercel.
2. Add environment variables in Vercel Project Settings:
   - `DATABASE_URL` — your Neon PostgreSQL URL (with `?sslmode=require`)
   - `BETTER_AUTH_SECRET` — a unique 32+ character random secret
   - `BETTER_AUTH_URL` — your Vercel URL (e.g. `https://your-app.vercel.app`)
   - Groq-powered drafting and dashboard taglines: set `AI_PROVIDER=openai`, `OPENAI_API_KEY` to your Groq API key, `OPENAI_BASE_URL=https://api.groq.com/openai/v1`, and `OPENAI_MODEL=openai/gpt-oss-20b`. These must be server-side Vercel environment variables for Production (and Preview too, if needed). Never prefix the key with `NEXT_PUBLIC_`.
   - Other supported options: `OPENAI_API_KEY` with an OpenAI-compatible `OPENAI_BASE_URL` / `OPENAI_MODEL`, or `ANTHROPIC_API_KEY` with optional `ANTHROPIC_MODEL`.
3. Run `pnpm db:migrate` once against your Neon database before first use.
4. Deploy — Vercel runs `pnpm build` (`prisma generate && next build`) automatically.

## AI drafting

If `OPENAI_API_KEY` or `ANTHROPIC_API_KEY` is set, the Create page uses AI drafting (natural language → editable structured contract draft). Dashboard taglines use the configured OpenAI-compatible provider. When no key is configured, drafting falls back to the manual 4-field form and the dashboard shows a local tagline. You can also set `AI_PROVIDER` explicitly to `openai`, `anthropic`, or `manual`.
