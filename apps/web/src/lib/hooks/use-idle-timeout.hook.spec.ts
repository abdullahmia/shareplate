import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionStore } from '@/lib/stores/session.store';
import { useIdleTimeout } from './use-idle-timeout.hook';

describe('useIdleTimeout (NFR-09)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useSessionStore.setState({
      user: {
        id: 'u-1',
        name: 'Donor One',
        role: 'donor',
        status: 'active',
        language: 'en',
      },
      isAuthenticated: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('signs user out after 30 minutes of inactivity', () => {
    const onIdle = vi.fn();
    renderHook(() => useIdleTimeout(30 * 60 * 1000, onIdle));

    expect(useSessionStore.getState().isAuthenticated).toBe(true);

    act(() => {
      vi.advanceTimersByTime(30 * 60 * 1000);
    });

    expect(useSessionStore.getState().isAuthenticated).toBe(false);
    expect(useSessionStore.getState().user).toBeNull();
    expect(onIdle).toHaveBeenCalledTimes(1);
  });
});
