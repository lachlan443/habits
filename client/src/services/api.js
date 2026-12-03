import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL ?? '/api';

// Give up on a request that hangs (e.g. a server that accepts the connection
// but never answers) so screens can show an error instead of loading forever.
export const REQUEST_TIMEOUT_MS = 15000;

// Fired when the session has expired mid-use. AuthContext listens and sends
// the user to login, instead of screens showing empty data.
export const UNAUTHORIZED_EVENT = 'habits:unauthorized';

// Only the session middleware answers 401 with this message (src/middleware/auth.js).
// Other 401s are answers to the request itself, e.g. a wrong password on login
// or on a password change, and must not end the session.
const SESSION_EXPIRED = 'Not authenticated';

/**
 * True when the server could not be reached: no response at all, a timeout,
 * or a gateway error from a proxy in front of a server that is down.
 * False for real answers from the server (400, 401, 404, ...).
 */
export function isNetworkError(error) {
  if (!error) return false;
  if (!error.response) return true;
  return [502, 503, 504].includes(error.response.status);
}

export function isSessionExpired(error) {
  return error?.response?.status === 401 && error.response.data?.error === SESSION_EXPIRED;
}

export function onResponseError(error) {
  if (isSessionExpired(error)) {
    window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
  }
  return Promise.reject(error);
}

const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.response.use((response) => response, onResponseError);

export default api;
