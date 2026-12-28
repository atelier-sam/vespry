import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAppPage, whenOnAppPage } from './onboarding-gate';

describe('visite guidée', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ne reconnaît que les pages de l’application', () => {
    for (const p of ['/', '/login', '/register', '/verify']) expect(isAppPage(p)).toBe(false);
    expect(isAppPage('/channels/@me')).toBe(true);
    expect(isAppPage('/channels/1/2')).toBe(true);
  });

  it('attend la connexion, puis ne se lance qu’une fois', () => {
    vi.useFakeTimers();
    const location = { pathname: '/login' };
    vi.stubGlobal('location', location);
    const run = vi.fn();
    whenOnAppPage(run);
    vi.advanceTimersByTime(3000);
    expect(run).not.toHaveBeenCalled();
    location.pathname = '/channels/@me';
    vi.advanceTimersByTime(3000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
