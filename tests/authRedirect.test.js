import { afterEach, describe, expect, it, vi } from 'vitest';

const setState = vi.hoisted(() => vi.fn());

vi.mock('../src/state.js', () => ({
  getState: () => ({}),
  setState,
}));
vi.mock('../src/lib/supabase.js', () => ({ getClient: vi.fn(), REMOTE: false }));

import { consumeAuthRedirectError } from '../src/lib/auth.js';

afterEach(() => {
  vi.unstubAllGlobals();
  setState.mockClear();
});

function installUrl(href) {
  const location = { href };
  const history = {
    state: null,
    replaceState: vi.fn((_state, _title, url) => { location.href = new URL(url, location.href).href; }),
  };
  vi.stubGlobal('window', { location, history });
  return { location, history };
}

describe('OAuth redirect errors', () => {
  it('reads query errors, shows a friendly message, and removes only error parameters', () => {
    const { location, history } = installUrl(
      'https://example.test/?keep=yes&error=access_denied&error_description=User%20cancelled#theme=dark'
    );

    consumeAuthRedirectError();

    expect(setState).toHaveBeenCalledWith({
      authOpen: true,
      authError: 'Google sign-in was cancelled. You can try again or use email sign-in.',
    });
    expect(history.replaceState).toHaveBeenCalledOnce();
    expect(location.href).toBe('https://example.test/?keep=yes#theme=dark');
  });

  it('reads hash errors and removes their parameters while preserving other hash values', () => {
    const { location } = installUrl(
      'https://example.test/path?keep=yes#access_token=secret&error=server_error&error_description=Provider%20failed'
    );

    consumeAuthRedirectError();

    expect(setState).toHaveBeenCalledWith({
      authOpen: true,
      authError: 'Google sign-in did not complete. Please try again or use email sign-in.',
    });
    expect(location.href).toBe('https://example.test/path?keep=yes#access_token=secret');
  });

  it('does nothing when the redirect URL has no OAuth error', () => {
    const { history } = installUrl('https://example.test/path?keep=yes#theme=dark');

    consumeAuthRedirectError();

    expect(setState).not.toHaveBeenCalled();
    expect(history.replaceState).not.toHaveBeenCalled();
  });
});
