// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  state: {},
  client: {},
}));

vi.mock('../src/state.js', () => ({
  getState: () => mocks.state,
  setState: (patch) => Object.assign(mocks.state, patch),
}));
vi.mock('../src/utils/students.js', () => ({ byRoll: () => null }));
vi.mock('../src/lib/supabase.js', () => ({
  getClient: async () => mocks.client,
  REMOTE: true,
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  mocks.state = {};
  mocks.client = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange(callback) {
        callback('INITIAL_SESSION', null);
      },
    },
  };
  window.history.replaceState({}, '', '/?error=server_error&error_description=Database+error+saving+new+user');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('initAuth OAuth redirect errors', () => {
  it('keeps the college account message after INITIAL_SESSION timers run', async () => {
    const { initAuth } = await import('../src/lib/auth.js');

    await initAuth();
    await vi.runAllTimersAsync();

    expect(mocks.state.authOpen).toBe(true);
    expect(mocks.state.authError).toBe('Use your ACEM college email, e.g. name.ace081bei004@acem.edu.np');
  });
});
