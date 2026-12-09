import { useSyncExternalStore } from 'react';

/**
 * "Connect Lichess" – OAuth 2 with PKCE, done entirely in the browser.
 * The user signs in on lichess.org itself; we only receive an access token
 * (no scopes requested), which the Lichess online opening explorer requires.
 * The token stays in this browser's localStorage.
 */
const KEY = 'ot.lichessAuth';
const PKCE_KEY = 'ot.lichessPkce';
const CLIENT_ID = 'opening-trainer';
const HOST = 'https://lichess.org';

export interface LichessAuth {
  token: string;
  username: string;
  expires: number;
}

let auth: LichessAuth | null = read();
let status = 'idle' as 'idle' | 'connecting' | 'error';
let lastError = '';
const listeners = new Set<() => void>();
let snapshot = { auth, status, error: lastError };
const emit = () => {
  snapshot = { auth, status, error: lastError };
  listeners.forEach((l) => l());
};

function read(): LichessAuth | null {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) || 'null') as LichessAuth | null;
    return a && a.expires > Date.now() ? a : null;
  } catch {
    return null;
  }
}

export function lichessToken(): string | null {
  return auth?.token ?? null;
}

export function useLichessAuth() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot,
  );
}

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const redirectUri = () => location.origin + location.pathname;

export async function connectLichess() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, back: location.hash || '#/' }));
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });
  location.assign(`${HOST}/oauth?${q}`);
}

/** Call once on start-up: finishes a sign-in if we were just redirected back from Lichess. */
export async function completeLichessConnect() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  let saved: { verifier: string; state: string; back: string } | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(PKCE_KEY) || 'null');
  } catch {
    /* ignore */
  }
  sessionStorage.removeItem(PKCE_KEY);
  const back = saved?.back ?? '#/';
  history.replaceState(null, '', location.pathname + back);
  if (q.has('error') || !saved || q.get('state') !== saved.state) {
    lastError = q.get('error') === 'access_denied' ? 'Connection cancelled.' : 'Could not connect to Lichess. Please try again.';
    status = 'error';
    emit();
    return;
  }
  status = 'connecting';
  emit();
  try {
    const res = await fetch(`${HOST}/api/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: q.get('code')!,
        code_verifier: saved.verifier,
        redirect_uri: redirectUri(),
        client_id: CLIENT_ID,
      }),
    });
    if (!res.ok) throw new Error(`token ${res.status}`);
    const t = (await res.json()) as { access_token: string; expires_in?: number };
    const acc = await fetch(`${HOST}/api/account`, { headers: { Authorization: `Bearer ${t.access_token}` } });
    const username = acc.ok ? ((await acc.json()) as { username: string }).username : 'Lichess';
    auth = { token: t.access_token, username, expires: Date.now() + (t.expires_in ?? 3600 * 24 * 300) * 1000 };
    localStorage.setItem(KEY, JSON.stringify(auth));
    status = 'idle';
    lastError = '';
  } catch {
    status = 'error';
    lastError = 'Could not finish connecting to Lichess. Please try again.';
  }
  emit();
}

export function disconnectLichess() {
  const t = auth?.token;
  auth = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  emit();
  if (t) fetch(`${HOST}/api/token`, { method: 'DELETE', headers: { Authorization: `Bearer ${t}` } }).catch(() => {});
}

/** Called when Lichess rejects the token (expired or revoked). */
export function dropLichessToken() {
  if (!auth) return;
  auth = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  emit();
}
