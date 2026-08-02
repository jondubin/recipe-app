import { Dropbox, DropboxAuth } from "dropbox";

// Set after creating your app at https://www.dropbox.com/developers/apps
const CLIENT_ID = import.meta.env.VITE_DROPBOX_CLIENT_ID as string;

const TOKEN_KEY = "recipe-app:dbx-tokens";

interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

function loadTokens(): StoredTokens | null {
  const raw = localStorage.getItem(TOKEN_KEY);
  return raw ? (JSON.parse(raw) as StoredTokens) : null;
}

function saveTokens(tokens: StoredTokens) {
  localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
}

export function isLoggedIn(): boolean {
  return loadTokens() !== null;
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
}

export async function startLogin(): Promise<void> {
  const auth = new DropboxAuth({ clientId: CLIENT_ID });
  const redirectUri = window.location.origin + window.location.pathname;
  const authUrl = await auth.getAuthenticationUrl(
    redirectUri,
    undefined,
    "code",
    "offline",
    undefined,
    undefined,
    true, // PKCE
  );
  sessionStorage.setItem("dbx-code-verifier", auth.getCodeVerifier());
  window.location.href = authUrl as string;
}

export async function completeLoginFromUrl(): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  if (!code) return false;

  const codeVerifier = sessionStorage.getItem("dbx-code-verifier");
  if (!codeVerifier) return false;

  const auth = new DropboxAuth({ clientId: CLIENT_ID });
  auth.setCodeVerifier(codeVerifier);
  const redirectUri = window.location.origin + window.location.pathname;

  const response = await auth.getAccessTokenFromCode(redirectUri, code);
  const result = response.result as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };

  saveTokens({
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: Date.now() + result.expires_in * 1000,
  });

  sessionStorage.removeItem("dbx-code-verifier");
  // Strip the ?code=... query param so a refresh doesn't try to reprocess it.
  window.history.replaceState({}, "", redirectUri);
  return true;
}

export async function getClient(): Promise<Dropbox> {
  const tokens = loadTokens();
  if (!tokens) throw new Error("Not logged in");

  const auth = new DropboxAuth({
    clientId: CLIENT_ID,
    refreshToken: tokens.refreshToken,
    accessToken: tokens.accessToken,
  });

  // Refresh a little before actual expiry.
  if (Date.now() > tokens.expiresAt - 60_000) {
    await auth.refreshAccessToken();
    saveTokens({
      accessToken: auth.getAccessToken(),
      refreshToken: tokens.refreshToken,
      expiresAt: Date.now() + (auth.getAccessTokenExpiresAt().getTime() - Date.now()),
    });
  }

  return new Dropbox({ auth });
}
