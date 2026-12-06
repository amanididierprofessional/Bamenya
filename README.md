# Bamenya 💛

A playful, private multiplayer game for two people who know each other.

## Stack

- Next.js App Router + TypeScript
- Supabase Auth, Postgres and Realtime
- YouTube Data API for music discovery; official YouTube IFrame Player for playback
- Vercel deployment

## Local development

1. Install Node.js 20.9 or newer.
2. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and publishable key.
3. Install dependencies with `npm install`.
4. Start the app with `npm run dev`.

## Supabase setup

Review and run `supabase/migrations/20261206000000_bamenya_initial_schema.sql` only in a dedicated Bamenya Supabase project. Do not run it in a project used by another app.

## Environment variables

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `YOUTUBE_DATA_API_KEY` (server-side only; never expose with `NEXT_PUBLIC_`)

## Product principles

- The music control is a small floating pill and must never change the game layout or move the hearts/cards.
- The room's server state is authoritative; clients should not independently decide whose turn it is or who won.
- Never expose Supabase secret/service-role keys in browser code.
