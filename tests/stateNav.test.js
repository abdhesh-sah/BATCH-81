// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('state navigation persistence', () => {
  it('restores the active class view from URL hash on reload', async () => {
    window.history.replaceState(null, '', '#/wall');
    const { getState } = await import('../src/state.js');
    expect(getState().mode).toBe('class');
    expect(getState().view).toBe('wall');
  });

  it('persists mode and view to sessionStorage and URL hash on setState', async () => {
    const { getState, setState } = await import('../src/state.js');
    setState({ mode: 'class', view: 'yearbook' });
    expect(window.location.hash).toBe('#/yearbook');
    expect(JSON.parse(window.sessionStorage.getItem('hub-nav'))).toEqual({
      mode: 'class',
      view: 'yearbook',
    });

    vi.resetModules();
    const { getState: getReloadedState } = await import('../src/state.js');
    expect(getReloadedState().mode).toBe('class');
    expect(getReloadedState().view).toBe('yearbook');
    expect(getState().view).toBe('yearbook');
  });

  it('does not overwrite OAuth callback hashes', async () => {
    window.history.replaceState(null, '', '/#access_token=abc&refresh_token=xyz');
    const { setState } = await import('../src/state.js');
    setState({ mode: 'class', view: 'journey' });
    expect(window.location.hash).toContain('access_token=abc');
  });
});
