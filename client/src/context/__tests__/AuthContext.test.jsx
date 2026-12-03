// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, cleanup } from '@testing-library/react';

vi.mock('../../services/authService', () => ({
  authService: { getMe: vi.fn(), getPreferences: vi.fn() }
}));
vi.mock('../../services/keyCache', () => ({
  writeCache: vi.fn(), readCache: vi.fn(), clearCache: vi.fn(), clearSessionCache: vi.fn()
}));
vi.mock('../../services/deviceUnlock', () => ({
  getEntry: vi.fn(), rememberKey: vi.fn(), enroll: vi.fn(), unlock: vi.fn(), disable: vi.fn(),
  isInstalled: vi.fn(() => false), markUnlocked: vi.fn(), isMarkedUnlocked: vi.fn(() => false),
  clearUnlockedFlag: vi.fn(), RELOCK_AFTER_MS: 300000
}));

import { AuthProvider, useAuth } from '../AuthContext';
import { authService } from '../../services/authService';
import { readCache } from '../../services/keyCache';
import { getEntry } from '../../services/deviceUnlock';
import { UNAUTHORIZED_EVENT } from '../../services/api';

const offline = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
const notSignedIn = () => Object.assign(new Error('401'), { response: { status: 401, data: { error: 'Not authenticated' } } });

function Probe() {
  const { loading, user, connectionError, masterKey } = useAuth();
  if (loading) return <p>loading</p>;
  return <p>{`user=${user?.username ?? 'none'} offline=${connectionError} key=${masterKey ? 'yes' : 'no'}`}</p>;
}

const mount = () => render(<AuthProvider><Probe /></AuthProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  authService.getPreferences.mockResolvedValue({});
  getEntry.mockResolvedValue(null);
  readCache.mockResolvedValue(null);
});

afterEach(cleanup);

describe('AuthContext session check', () => {
  it('treats an unreachable server as offline, not logged out', async () => {
    authService.getMe.mockRejectedValue(offline());
    mount();
    expect(await screen.findByText('user=none offline=true key=no')).toBeTruthy();
  });

  it('treats a 401 as logged out', async () => {
    authService.getMe.mockRejectedValue(notSignedIn());
    authService.getPreferences.mockRejectedValue(notSignedIn());
    mount();
    expect(await screen.findByText('user=none offline=false key=no')).toBeTruthy();
  });

  it('retries when the device comes back online', async () => {
    authService.getMe.mockRejectedValue(offline());
    mount();
    await screen.findByText('user=none offline=true key=no');
    authService.getMe.mockResolvedValue({ user: { id: 1, username: 'sam' } });
    readCache.mockResolvedValue('cached-key');
    await act(async () => { window.dispatchEvent(new Event('online')); });
    expect(await screen.findByText('user=sam offline=false key=yes')).toBeTruthy();
  });

  it('drops an expired session from memory so the user is sent to login', async () => {
    authService.getMe.mockResolvedValue({ user: { id: 1, username: 'sam' } });
    readCache.mockResolvedValue('cached-key');
    mount();
    await screen.findByText('user=sam offline=false key=yes');
    act(() => { window.dispatchEvent(new Event(UNAUTHORIZED_EVENT)); });
    await waitFor(() => expect(screen.getByText('user=none offline=false key=no')).toBeTruthy());
  });
});
