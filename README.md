# spend

Personal spending tracker: three tabs (spaces, moments, long term), custom categories per tab,
a 0–3 "worth it" rating, SimpleFIN bank sync, and auto-categorizing that learns from what you confirm.

- Bank purchases arrive as grey rows. Tap ✓ to accept the guess, or tap the row to change it.
  Every confirm or "not spending" teaches the categorizer (`src/learn.js`).
- Money coming in (refunds, card payments received) is hidden automatically.
- Settings → Import takes a CSV downloaded from a Google Sheets tab.

## Deploy (Cloudflare Workers + D1)
    npm install
    npx wrangler login
    npx wrangler d1 create spend          # copy the database_id into wrangler.jsonc
    npx wrangler d1 execute spend --remote --file schema.sql
    npx wrangler secret put APP_PASSWORD   # the password you'll sign in with
    npx wrangler secret put SESSION_SECRET # any long random string
    npx wrangler deploy

Bank sync runs daily (cron in wrangler.jsonc) and on "Sync now".

## Run locally
    printf 'APP_PASSWORD=test\nSESSION_SECRET=dev\n' > .dev.vars
    npx wrangler d1 execute spend --local --file schema.sql
    npx wrangler dev
