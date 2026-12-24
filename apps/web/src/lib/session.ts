import { useSyncExternalStore } from 'react';
import { ApiError } from './api-error';
import type { AuthResponse, User } from './api-types';

export type Session =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: User };

/**
 * The access token lives only in this variable. localStorage would hand it to any injected script
 * and keep it after the tab closes. The refresh token is in an HttpOnly cookie we never see.
 */
let accessToken: string | null = null;
let session: Session = { status: 'loading' };
let refreshing: Promise<string | null> | null = null;

const listeners = new Set<() => void>();
const otherTabs = new BroadcastChannel('pulseboard-session');

export const getAccessToken = () => accessToken;
export const getSession = () => session;

export function subscribeToSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session {
  return useSyncExternalStore(subscribeToSession, getSession);
}

function setSession(next: Session, token: string | null): void {
  accessToken = token;
  session = next;
  listeners.forEach((listener) => listener());
}

function signedIn({ accessToken, user }: AuthResponse): string {
  setSession({ status: 'signed-in', user }, accessToken);
  return accessToken;
}

/**
 * A refresh token works once, and using it twice looks like theft: the API revokes the session.
 * So refreshes must never overlap.
 * - Inside a tab, everyone who needs a token waits for the same promise.
 * - Between tabs, which share the cookie, a lock makes them take turns.
 */
export function refreshSession(): Promise<string | null> {
  refreshing ??= exclusively(async () => {
    // keepalive lets the request finish if the page is reloaded halfway. Otherwise the server
    // could swap the token while the browser never stores the new cookie.
    const response = await fetch('/api/auth/refresh', { method: 'POST', keepalive: true });
    if (response.status === 401) {
      setSession({ status: 'signed-out' }, null);
      return null;
    }
    // The server is down, not the session: keep the user signed in and let the caller retry.
    if (!response.ok) throw await ApiError.from(response);
    return signedIn((await response.json()) as AuthResponse);
  }).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** On page load the token is gone from memory. The cookie, if any, brings the session back. */
export async function restoreSession(): Promise<void> {
  setSession({ status: 'loading' }, null);
  try {
    await refreshSession();
  } catch {
    setSession({ status: 'unreachable' }, null);
  }
}

export async function signIn(
  action: 'login' | 'register',
  credentials: Record<string, string>,
): Promise<void> {
  await exclusively(async () => {
    const response = await fetch(`/api/auth/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    if (!response.ok) throw await ApiError.from(response);
    signedIn((await response.json()) as AuthResponse);
  });
  otherTabs.postMessage('signed-in');
}

/** Throws when the server cannot be reached: only it can clear an HttpOnly cookie. */
export async function signOut(): Promise<void> {
  await exclusively(async () => {
    const response = await fetch('/api/auth/logout', { method: 'POST' });
    if (!response.ok) throw await ApiError.from(response);
    setSession({ status: 'signed-out' }, null);
  });
  otherTabs.postMessage('signed-out');
}

otherTabs.onmessage = ({ data }: MessageEvent<unknown>) => {
  if (data === 'signed-out') setSession({ status: 'signed-out' }, null);
  // The cookie now belongs to a new session, maybe of another user.
  if (data === 'signed-in') void refreshSession().catch(() => undefined);
};

function exclusively<T>(work: () => Promise<T>): Promise<T> {
  // Missing on plain http outside localhost. One tab is still safe there.
  if (!('locks' in navigator)) return work();
  return navigator.locks.request('pulseboard-session', work);
}
