# NFTA LIVE MATCH

A separate React + Vite application for the New Fantasy League live match center.

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `npm run dev`.

## Deployment

Create a separate Vercel project and set its Root Directory to `nfta-live-match-fresh`. Add the two Vite environment variables in Vercel.

## Important

This directory is intentionally new. Do not overwrite the existing application or the `main` branch. Database RPC and table names must match the Supabase migrations before using admin match controls.