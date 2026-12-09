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

interface Pending {
  verifier: string;
  state: string;
  back: string;
  popup: boolean;
  at: number;
}

// The sign-in may come back in another tab (pop-up, or a phone switching tabs), so the PKCE data
// lives in localStorage – sessionStorage is per tab. It's short-lived and removed once used.
function savePending(p: Pending) {
  try {
    localStorage.setItem(PKCE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}
function takePending(): Pending | null {
  let p: Pending | null = null;
  try {
    p = JSON.parse(localStorage.getItem(PKCE_KEY) || sessionStorage.getItem(PKCE_KEY) || 'null');
  } catch {
    /* ignore */
  }
  try {
    localStorage.removeItem(PKCE_KEY);
    sessionStorage.removeItem(PKCE_KEY);
  } catch {
    /* ignore */
  }
  return p && Date.now() - (p.at ?? 0) < 30 * 60 * 1000 ? p : null;
}

// Another tab (the sign-in pop-up) finished connecting: pick up the token without reloading.
if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    auth = read();
    status = 'idle';
    lastError = '';
    emit();
  });

/**
 * Sign in on lichess.org in a pop-up (a new tab on phones), so the page you're on – a lesson
 * half-way through, an explorer position – stays exactly as it is. Falls back to a full-page
 * redirect (returning to the same page) if pop-ups are blocked.
 */
export async function connectLichess() {
  // Open the window first, synchronously, so it counts as a response to the click.
  const win = window.open('', 'lichess-signin', 'popup,width=520,height=720');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  savePending({ verifier, state, back: location.hash || '#/', popup: !!win, at: Date.now() });
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
  });
  const url = `${HOST}/oauth?${q}`;
  if (win) {
    win.location.href = url;
    win.focus();
  } else location.assign(url);
}

/** Shown in the sign-in tab if the browser won't let it close itself. */
function showDoneBanner(username: string) {
  const el = document.createElement('div');
  el.className = 'signin-done';
  el.innerHTML = `<div><strong>Connected to Lichess${username ? ` as ${username.replace(/[<>&"]/g, '')}` : ''}.</strong><br>You can close this tab and go back to where you were – it’s already updated.</div>`;
  const btn = document.createElement('button');
  btn.textContent = 'Close tab';
  btn.onclick = () => window.close();
  el.appendChild(btn);
  document.body.appendChild(el);
}

/** Call once on start-up: finishes a sign-in if we were just redirected back from Lichess. */
export async function completeLichessConnect() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  const saved = takePending();
  const back = saved?.back ?? '#/';
  history.replaceState(null, '', location.pathname + back);
  const inPopup = !!saved?.popup && (!!window.opener || window.name === 'lichess-signin');
  if (q.has('error') || !saved || q.get('state') !== saved.state) {
    lastError = q.get('error') === 'access_denied' ? 'Connection cancelled.' : 'Could not connect to Lichess. Please try again.';
    status = 'error';
    emit();
    if (inPopup) window.close();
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
    localStorage.setItem(KEY, JSON.stringify(auth)); // also tells the original tab (storage event)
    status = 'idle';
    lastError = '';
    if (saved.popup) {
      window.close();
      // Still open (some browsers refuse): say so, so nobody wonders why there are two tabs.
      setTimeout(() => !window.closed && showDoneBanner(username), 300);
    }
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
