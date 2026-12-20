# Updated project and deployment notes

This release uses the included Supabase api Edge Function for all simulation operations. The old browser engine and its external workspace RPC are no longer required. Deploy both parts. Updating Vercel alone will not install the backend.

For an existing installation, back up your data and check the migration history and osdb schema against the included SQL before applying anything. If the schema differs, use a separate fresh Supabase project for verification. This package does not import legacy RPC snapshots or modify an existing hosted service. Deploy the api function before switching the frontend. Follow sections 2 and 3 below.

## Demo checks

- Concurrency Control > Read/Write Conflict starts a shared reader and a waiting writer. Commit the reader to release the writer. Scenario 3 remains a separate two-writer exercise.
- Scenario 2 starts P2 in Waiting. Watch Processes while stepping through P1's four ticks. P2 becomes ready when the 320 MB partition is free.
- Dashboard shows CPU now for the running process and average usage in the chart header. Stepping ends at completion.
- Reset clears simulation state only. Pause first, then use Database Records > Restore Demo Data to clear simulation state and restore the five original balances. Custom records are retained. Changed rows advance their versions.
- Run npm ci and npm test at the root for embedded PostgreSQL tests. In frontend run npm ci and npm run build for the production build.

# OS-DB Manager • Supabase and Vercel

Use Node 22.12+ and Git. The React app is in frontend/. The Deno API and private PostgreSQL tables are in supabase/. Do not upload the ZIP itself to GitHub. Extract it first. These instructions use Supabase CLI v2.

## 1. Push to GitHub

Create an empty personal GitHub repository (private is fine). Open the extracted folder containing this README in VS Code. In its terminal, replace YOUR_USERNAME and run

    git init
    git add .
    git status
    git commit -m "OS-DB Manager for Supabase and Vercel"
    git branch -M main
    git remote add origin https://github.com/YOUR_USERNAME/os-db-manager.git
    git push -u origin main

Only frontend/.env.example should be present among environment files. Never commit a database password, service role key or access token.

## 2. Supabase

Create a fresh project at https://supabase.com/dashboard and keep its database password private. Save its project reference, project URL and publishable key (sb_publishable_...). Leave email authentication enabled. From the extracted repository root, run each command separately. Replace YOUR_PROJECT_REF with the actual reference. Supply the database password only at the CLI prompt.

    npx supabase@2 login
    npx supabase@2 link --project-ref YOUR_PROJECT_REF
    npx supabase@2 db push
    npx supabase@2 functions deploy api --use-api

Review the migration name before accepting. If prompted to install the CLI via npx, confirm. The --use-api option uses remote bundling. No local MySQL, Docker or Express server is needed for hosted deployment. Do not run the old SQL files or run supabase init again. This migration creates a dedicated osdb schema. Keep it out of the Data API exposed schemas. The database starts empty. Each confirmed account gets its own session and five sample records on first access. Old accounts, local MySQL data and pending connections are not imported.

The function uses the hosted environment's SUPABASE_DB_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEYS (legacy fallback SUPABASE_ANON_KEY). Leave supabase/config.toml in place. The gateway JWT switch is off because the handler verifies each bearer token with Supabase Auth before database access. OPTIONS preflight is public. Each database transaction switches to the authenticated role with the verified user ID and applies row-level security. Anonymous access is denied.

## 3. Vercel

At https://vercel.com/new import that GitHub repository. Choose the personal Hobby plan for an eligible noncommercial demo. Choose Vite, root directory frontend, install command npm ci, build command npm run build and output directory dist. In Environment Variables add both values before deploying

    VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
    VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME

Use the exact Project URL without /rest/v1. The client derives /functions/v1/api from this URL. Use a publishable key, never a secret key. Redeploy after changing either value.

## 4. Authentication and verification

In Supabase Authentication > URL Configuration set Site URL to the final https://...vercel.app origin. Allow its exact confirmation redirect URL ending in /. Add http://localhost:5173/ for local development if needed. Use a real email to register and confirm it, or create a confirmed test user in Authentication > Users with a password of at least eight characters. Each person signs in separately. For an invite-only class, provision accounts and disable public registration. For a production audience configure email delivery, rate limits and abuse protection.

Optional after deployment, restrict browser CORS to the production origin with no trailing slash

    npx supabase@2 secrets set APP_ORIGIN=https://YOUR-APP.vercel.app

That setting also blocks other browser origins including localhost and Vercel previews. Remove it when needed with npx supabase@2 secrets unset APP_ORIGIN. Authentication remains mandatory either way.

Open your Vercel URL, sign in, load Normal Execution, start, pause, step, resume and export CSV from Reports. Verify the normal demo finishes four processes. Reload and check persistence. Load the deadlock scenario and resolve the suggested victim. A second account should have its own clean dashboard. Use demonstration data only.

## 5. How execution works

One request is one PostgreSQL transaction. The session row is locked while processing. SQL writes, logs and the engine snapshot commit together. Execute stages a proposed change and records its version. Commit locks the record, checks the version and applies it atomically. Rollback discards the proposal. Shared/exclusive locks and deadlocks are educational simulations. A database connection never stays open between manual clicks.

A visible dashboard requests progress while running. A due status request advances at most one tick. Closing or hiding every dashboard stops polling. Reopening resumes from the saved state without replaying elapsed time. The selected interval is approximate and affected by network latency. The manual Step control works when paused. Up to 100 processes per workspace and a rolling 2,000-entry timeline are intended for classroom examples. Keep an eye on Supabase invocation quotas, especially at short tick intervals. No background scheduler is installed.

## 6. Local verification and updates

From the repository root run npm ci then npm test. The tests use embedded PostgreSQL (PGlite) with a simulated auth schema. No hosted database is touched. To develop the frontend against the deployed API, in PowerShell run

    cd frontend
    Copy-Item .env.example .env.local
    # Fill in the two frontend values before starting Vite.
    npm ci
    npm run dev

Run npm run build from frontend to verify production compilation. Future pushes to the linked branch rebuild Vercel. For changed function code run npx supabase@2 functions deploy api --use-api from the repository root. For new migrations run npx supabase@2 db push. Vercel does not deploy Supabase automatically.

## Troubleshooting

- Setup screen on Vercel: check both VITE_ values, root directory and redeploy.
- 401 or 403: confirm email, sign out, sign back in and check the project URL and key match.
- 404: check the function name api and the deployed project reference.
- 500: check the function logs and migration history. Check that osdb.simulation_sessions exists in this project. Do not rerun the old public-schema SQL.
- No verification email: check Spam and Supabase Auth logs. The default email service has restrictions. Use a dashboard-created confirmed test account for the demo if necessary.
- A free project can pause after inactivity. Check the dashboard before your presentation.

References
- https://supabase.com/docs/guides/deployment/database-migrations
- https://supabase.com/docs/guides/functions/deploy
- https://supabase.com/docs/guides/functions/secrets
- https://vercel.com/docs/frameworks/frontend/vite
