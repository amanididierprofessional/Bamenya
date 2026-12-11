# Tasgame

A simple real-time multiplayer elimination game. Players join with a display name and a six-character room code, then take turns pouring water from one shared golden tap into one shared glass. The player whose pour makes the glass overflow is eliminated. The last player standing wins.

## Stack

- Next.js 15 / React 19
- Supabase Auth (anonymous guest sessions), Postgres RPCs, and Realtime
- Vercel deployments

## Local setup

1. Install dependencies with `npm install`.
2. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Enable **Anonymous Sign-Ins** in Supabase Authentication.
4. Apply the Tasgame database functions and columns from the migration applied to the connected Bamenya Supabase project.
5. Run `npm run dev`.

## Gameplay

- Create a room to receive a shareable code.
- Up to 12 players can join with a name; no email or password is required.
- The host starts the game when at least two players have joined.
- Players take turns. Hold the screen or hold **Space** on desktop to pour; releasing stops the pour.
- The database records each pour and advances the turn for every connected player in real time.
