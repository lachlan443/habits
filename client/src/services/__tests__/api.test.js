// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { isNetworkError, isSessionExpired, onResponseError, UNAUTHORIZED_EVENT, REQUEST_TIMEOUT_MS } from '../api';
import api from '../api';

const httpError = (status, data = {}, url = '/habits') => ({ config: { url }, response: { status, data } });

describe('isNetworkError', () => {
  it('is true when there is no response (offline, refused, timeout)', () => {
    expect(isNetworkError({ code: 'ERR_NETWORK' })).toBe(true);
    expect(isNetworkError({ code: 'ECONNABORTED' })).toBe(true);
  });

  it('is true for gateway errors from a proxy in front of a down server', () => {
    [502, 503, 504].forEach(status => expect(isNetworkError(httpError(status))).toBe(true));
  });

  it('is false for real answers from the server', () => {
    [400, 401, 403, 404, 500].forEach(status => expect(isNetworkError(httpError(status))).toBe(false));
    expect(isNetworkError(null)).toBe(false);
  });
});

describe('session expiry', () => {
  afterEach(() => vi.restoreAllMocks());

  it('recognises the session middleware 401', () => {
    expect(isSessionExpired(httpError(401, { error: 'Not authenticated' }))).toBe(true);
  });

  it('ignores 401s that answer the request, like a wrong password', () => {
    expect(isSessionExpired(httpError(401, { error: 'Invalid username or password' }, '/auth/login'))).toBe(false);
    expect(isSessionExpired(httpError(401, { error: 'Current password is incorrect' }, '/auth/password'))).toBe(false);
    expect(isSessionExpired({ code: 'ERR_NETWORK' })).toBe(false);
  });

  it('fires the unauthorized event for an expired session and still rejects', async () => {
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    const error = httpError(401, { error: 'Not authenticated' });
    await expect(onResponseError(error)).rejects.toBe(error);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });

  it('does not fire it for a wrong password', async () => {
    const listener = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, listener);
    await expect(onResponseError(httpError(401, { error: 'Current password is incorrect' }))).rejects.toBeTruthy();
    expect(listener).not.toHaveBeenCalled();
    window.removeEventListener(UNAUTHORIZED_EVENT, listener);
  });
});

describe('api client', () => {
  it('times out hung requests', () => {
    expect(api.defaults.timeout).toBe(REQUEST_TIMEOUT_MS);
  });
});
