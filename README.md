# Recipes

A simple recipe collection app. Recipes are stored as a single `recipes.json`
file in this app's own Dropbox App folder, so they sync automatically between
devices. Installable as a PWA (Add to Home Screen) on phone.

## One-time setup

### 1. Create a Dropbox app

1. Go to https://www.dropbox.com/developers/apps and click "Create app".
2. Choose **Scoped access**, then **App folder** access (this app will only
   ever see its own folder, e.g. `Apps/Recipes/`, not your whole Dropbox).
3. Name it something like "Recipes".
4. In the app's **Settings** tab:
   - Copy the **App key** — this goes in `.env.local` as `VITE_DROPBOX_CLIENT_ID`.
   - Under **OAuth 2** → **Redirect URIs**, add:
     - `http://localhost:5173/` (for local dev — check the port Vite prints)
     - Your deployed Vercel URL, e.g. `https://recipe-app-xxxx.vercel.app/`
5. In the **Permissions** tab, make sure `files.content.write` and
   `files.content.read` are checked, then click Submit.

### 2. Configure the app

```
cp .env.local.example .env.local   # if not already present
# edit .env.local and set VITE_DROPBOX_CLIENT_ID to your App key
```

### 3. Run locally

```
npm install
npm run dev
```

### 4. Deploy

```
npm install -g vercel   # if you don't have it
vercel
```

After the first deploy, add the resulting `https://...vercel.app/` URL to the
Dropbox app's Redirect URIs (step 1 above) and redeploy if the URL changes.

## Notes

- Data model: `src/recipes.ts` — array of recipes in one JSON file, whole file
  rewritten on every save. Fine for one person's recipe collection; would need
  a smarter merge strategy if this ever became multi-writer.
- Auth: `src/dropbox-auth.ts` — OAuth2 PKCE flow, no backend/server needed.
