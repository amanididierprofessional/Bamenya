# Bamenya 💛

A playful, private multiplayer game for two people who know each other.

## Stack
- Next.js App Router + TypeScript
- Supabase Auth, PostgreSQL and Realtime
- YouTube Data API for song discovery and the official YouTube IFrame Player for playback
- Vercel hosting

## Local development
1. Install Node.js 20.9 or newer.
2. Copy .env.example to .env.local and fill in the Supabase URL and publishable key.
3. Run npm install.
4. Run npm run dev.

## Supabase
Review supabase/migrations/20261206000000_bamenya_initial_schema.sql and apply it only to a dedicated Bamenya Supabase project. The Supabase project URL supplied at setup currently resolves to a project named Astala, so it has deliberately not been modified.

## Environment variables
- NEXT_PUBLIC_SUPABASE_URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
- YOUTUBE_DATA_API_KEY (server-side only; never expose with NEXT_PUBLIC_)

## Product principles
- Music is a small floating pill and must never affect the game layout or move the hearts/cards.
- The server is authoritative for turns, answers, hearts and winner state.
- Never expose Supabase secret/service-role keys in browser code.
- The current screen is a UI prototype; room creation, real-time gameplay and live music search still need their server-side flows.
