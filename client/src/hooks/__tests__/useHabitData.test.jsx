// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ masterKey: 'key' }) }));
vi.mock('../../services/habitService', () => ({ habitService: { getHabits: vi.fn() } }));
vi.mock('../../services/completionService', () => ({
  completionService: {
    getCompletions: vi.fn(),
    getTotalCompletions: vi.fn(),
    createCompletion: vi.fn(),
    deleteCompletionByDate: vi.fn()
  }
}));

import { useHabitData, ACTION_ERROR_MS } from '../useHabitData';
import { habitService } from '../../services/habitService';
import { completionService } from '../../services/completionService';

const offline = () => Object.assign(new Error('Network Error'), { code: 'ERR_NETWORK' });
const HABITS = [{ id: 1, name: 'Read' }, { id: 2, name: 'Walk' }];
const DONE = [{ habit_id: 1, date: '2026-12-03', status: 'completed' }];

function serverUp() {
  habitService.getHabits.mockResolvedValue(HABITS);
  completionService.getCompletions.mockResolvedValue(DONE);
  completionService.getTotalCompletions.mockResolvedValue(7);
}

function serverDown() {
  habitService.getHabits.mockRejectedValue(offline());
  completionService.getCompletions.mockRejectedValue(offline());
  completionService.getTotalCompletions.mockRejectedValue(offline());
  completionService.createCompletion.mockRejectedValue(offline());
  completionService.deleteCompletionByDate.mockRejectedValue(offline());
}

const render = () => renderHook(() => useHabitData('2026-11-27', '2026-12-03'));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe('useHabitData errors', () => {
  it('sets error, not an empty success, when the first load fails', async () => {
    serverDown();
    const { result } = render();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeTruthy();
    expect(result.current.habits).toEqual([]);
  });

  it('clears the error once a retry succeeds', async () => {
    serverDown();
    const { result } = render();
    await waitFor(() => expect(result.current.error).toBeTruthy());
    serverUp();
    await act(() => result.current.reload());
    expect(result.current.error).toBeNull();
    expect(result.current.habits).toEqual(HABITS);
  });

  it('keeps the data on screen when a reload fails', async () => {
    serverUp();
    const { result } = render();
    await waitFor(() => expect(result.current.habits).toEqual(HABITS));
    serverDown();
    await act(() => result.current.reload());
    expect(result.current.error).toBeTruthy();
    expect(result.current.habits).toEqual(HABITS);
    expect(result.current.completions).toEqual(DONE);
  });

  it('rolls back a check-in that fails and says so', async () => {
    serverUp();
    const { result } = render();
    await waitFor(() => expect(result.current.habits).toEqual(HABITS));
    serverDown();
    await act(() => result.current.setStatus(2, '2026-12-03', 'completed'));
    expect(result.current.completions).toEqual(DONE);
    expect(result.current.actionError).toMatch(/Couldn't save/);
  });

  it('restores the previous status when clearing a check-in fails', async () => {
    serverUp();
    const { result } = render();
    await waitFor(() => expect(result.current.completions).toEqual(DONE));
    serverDown();
    await act(() => result.current.setStatus(1, '2026-12-03', null));
    expect(result.current.completions).toEqual(DONE);
  });

  it('rolls back skip-all when it fails', async () => {
    serverUp();
    const { result } = render();
    await waitFor(() => expect(result.current.completions).toEqual(DONE));
    serverDown();
    await act(() => result.current.skipAll([2], '2026-12-03'));
    expect(result.current.completions).toEqual(DONE);
    expect(result.current.actionError).toMatch(/Couldn't skip/);
  });

  it('hides the action error after a few seconds', async () => {
    serverUp();
    const { result } = render();
    await waitFor(() => expect(result.current.habits).toEqual(HABITS));
    vi.useFakeTimers();
    serverDown();
    await act(() => result.current.setStatus(2, '2026-12-03', 'completed'));
    expect(result.current.actionError).toBeTruthy();
    act(() => { vi.advanceTimersByTime(ACTION_ERROR_MS); });
    expect(result.current.actionError).toBeNull();
  });
});
