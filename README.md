# Reddit Account Detector Dashboard (Next.js)

A Next.js App Router dashboard to manage Reddit accounts, store their profile URLs, toggle **Active / Deactivated** status, and check live Reddit status (`active`, `suspended`, or `not_found`).

## Setup

1. Open [`.env`](.env) (see [`.env.example`](.env.example)) and add your Reddit OAuth app credentials from `https://www.reddit.com/prefs/apps` (optional, recommended to avoid rate limits):
   - `REDDIT_CLIENT_ID`
   - `REDDIT_CLIENT_SECRET`
   - `REDDIT_USER_AGENT`
2. Run in development mode from `d:\Work\Reddiit\Account detecter`:
   ```powershell
   npm run dev
   ```
   Or build and run in production mode:
   ```powershell
   npm run build
   npm start
   ```
3. Open `http://localhost:3000` in your browser.
