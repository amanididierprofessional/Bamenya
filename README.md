# Bamenya 💛

A private, real-time multiplayer quiz for two people.

## How it works
- The host creates a registered account and signs in.
- The host creates a room and writes the questions and correct answers.
- Bamenya generates a six-character room code and a private share link.
- The invited friend joins with only a display name using Supabase Anonymous Auth. No email, password or registration is required.
- Both players receive live room, player, answer and music updates through Supabase Realtime.
- Turns, hearts and the winner are decided by secure Postgres RPCs, not trusted to the browser.
- Search results come from the YouTube Data API; playback uses the official YouTube embedded player.

## Stack
- Next.js App Router + TypeScript
- Supabase Auth, PostgreSQL, RLS and Realtime
- YouTube Data API v3 + YouTube embedded player
- Vercel hosting

## Required configuration
Vercel project environment variables:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `YOUTUBE_DATA_API_KEY` (server-only; never prefix it with `NEXT_PUBLIC_`)

In Supabase Dashboard → Authentication → Sign In / Providers, enable **Anonymous Sign-Ins** so invited guests can join without registering. Under Authentication → URL Configuration, add `https://bamenya-iota.vercel.app/**` to the allowed Redirect URLs; do not replace Astala's existing Site URL. Anonymous users still receive their own authenticated session, allowing room membership and realtime updates to be protected by RLS. The existing Astala new-user trigger has been adjusted to skip profile/role creation for anonymous invitees while preserving the normal registered-user flow. Consider enabling CAPTCHA/rate limits for anonymous sign-ins before public launch.

Create a YouTube Data API v3 key in Google Cloud Console, enable YouTube Data API v3 for the project, and add the key to Vercel as `YOUTUBE_DATA_API_KEY` for Production, Preview and Development. Restrict the key to YouTube Data API v3. The key is used only by the server-side search endpoint.

## Local development
1. Use Node.js 20.9 or newer.
2. Copy `.env.example` to `.env.local` and fill in the three variables above.
3. Run `npm install`.
4. Run `npm run dev`.

## Supabase migrations
The migrations in `supabase/migrations` are Bamenya-prefixed and have been applied to the existing Astala Supabase project. They do not modify Astala's existing application tables. Review migration SQL before applying it to another project.

## Security notes
- The browser uses only the Supabase publishable key; no service-role key is exposed.
- RLS limits room reads to participants.
- Room creation, joining, starting, answers, hearts and music state changes go through validated SECURITY DEFINER RPCs.
- Correct answers are not selectable by browser clients.
- The YouTube API key remains server-side.
