# Getting the Google OAuth Client ID

This replaces the old Firebase auth. It is free, no billing, no quota worth worrying about.

## Steps (console.cloud.google.com)

1. Sign in with the Google account that will *own* this.
2. Top bar → **project selector** → **New Project**.
   Name: `kyrgyzstan-zhyldyzy` → **Create**. Select it.
3. Left menu → **APIs & Services** → **OAuth consent screen**.
   - User type: **External** → **Create**.
   - App name: `Kyrgyzstan Zhyldyzy`. User support email: your email.
   - Authorized domains: add `CHANGE-ME.kg`.
   - Developer contact email: your email. **Save and continue**.
   - Scopes: skip (default is fine). **Save and continue**.
   - Test users: skip. **Save and continue** → **Back to dashboard**.
   - Click **Publish app** → confirm. (Otherwise only test users can sign in.)
     Basic sign-in needs no Google verification review.
4. **APIs & Services** → **Credentials** → **+ Create credentials** →
   **OAuth client ID**.
   - Application type: **Web application**.
   - Name: `zhyldyzy-web`.
   - **Authorized JavaScript origins** — add ALL of:
     - `https://CHANGE-ME.kg`
     - `https://www.CHANGE-ME.kg`
     - `http://localhost:5500`  (or whatever you use for local testing)
   - Authorized redirect URIs: leave empty (we use Google Identity Services,
     not the redirect flow).
   - **Create**.
5. A dialog shows **Client ID** like `838...-abc123.apps.googleusercontent.com`.

## Send me

- The **Client ID** string.

That value goes into:
- `GOOGLE_CLIENT_ID` in `/etc/zhyldyzy-vote/env` on the VPS (server verifies tokens),
- `GOOGLE_CLIENT_ID` at the top of `assets/voting.js`.

Origins can be added later (Clients → your client → Authorized JavaScript origins); the Client ID does not change.

It is not a secret (it ships in the page), but keep the project tidy — don't add
extra origins you don't need.
