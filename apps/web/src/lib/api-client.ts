import { ApiError } from './api-error';
import { getAccessToken, refreshSession } from './session';

interface Options {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/**
 * Calls the API as the current user. An expired access token is renewed and the request repeated
 * once, so nobody above this function ever deals with token expiry.
 */
export async function api<T = void>(path: string, options: Options = {}): Promise<T> {
  const token = getAccessToken() ?? (await refreshSession());
  let response = await send(path, options, token);

  if (response.status === 401) {
    // Another request may have renewed the token while this one was on its way.
    const current = getAccessToken();
    const fresh = current && current !== token ? current : await refreshSession();
    if (fresh) response = await send(path, options, fresh);
  }

  if (!response.ok) throw await ApiError.from(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function send(path: string, { method = 'GET', body, signal }: Options, token: string | null) {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  return fetch(`/api${path}`, { method, headers, signal, body: JSON.stringify(body) });
}
