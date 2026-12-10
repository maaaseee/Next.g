import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '../stores/authStore';
import { usePreferencesStore } from '../stores/preferencesStore';
import { useGamesStore } from '../stores/gamesStore';

describe('useAuthStore (Cookie-based Auth)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('initializes with unauthenticated state', () => {
    const auth = useAuthStore();
    expect(auth.isAuthenticated).toBe(false);
    expect(auth.user).toBeNull();
    expect(auth.token).toBeNull();
    expect(auth.authHeader).toEqual({});
  });

  it('manages onboarding modal open/close states', () => {
    const auth = useAuthStore();

    expect(auth.isOnboardingModalOpen).toBe(false);
    auth.openOnboardingModal();
    expect(auth.isOnboardingModalOpen).toBe(true);
    auth.closeOnboardingModal();
    expect(auth.isOnboardingModalOpen).toBe(false);
  });

  it('uses the session token as a fallback when cookies are unavailable', () => {
    const auth = useAuthStore();
    auth.token = 'mock-jwt-token-123';
    expect(auth.authHeader).toEqual({ Authorization: 'Bearer mock-jwt-token-123' });
  });

  it('sends the session token when confirming a social nickname', async () => {
    const auth = useAuthStore();
    auth.token = 'oauth-token';
    auth.user = { id: 'user-1', name: 'suggested', avatar_url: null, provider: 'github', onboarded: false };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ user: { name: 'gamer' } }) });
    vi.stubGlobal('fetch', fetchMock);

    expect(await auth.updateNickname('gamer')).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/users/me'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer oauth-token' }),
    }));
    expect(auth.user.name).toBe('gamer');
  });

  it('authenticates setup and does not mark it complete on failure', async () => {
    const auth = useAuthStore();
    auth.token = 'oauth-token';
    auth.user = { id: 'user-1', name: 'gamer', avatar_url: null, provider: 'github', onboarded: false };
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, json: async () => ({ message: 'Unauthorized' }) });
    vi.stubGlobal('fetch', fetchMock);

    expect(await usePreferencesStore().completeSetup()).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/auth/complete-setup'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer oauth-token' }),
    }));
    expect(auth.user.onboarded).toBe(false);
  });

  it('sends the session token when loading the library', async () => {
    const auth = useAuthStore();
    auth.token = 'oauth-token';
    auth.user = { id: 'user-1', name: 'gamer', avatar_url: null, provider: 'github', onboarded: true };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => [], headers: new Headers() });
    vi.stubGlobal('fetch', fetchMock);

    await useGamesStore().fetchGames();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/games?'), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer oauth-token' }),
    }));
  });

  it('clears state on logout', async () => {
    const auth = useAuthStore();
    auth.isLocalOfflineMode = true;
    auth.user = {
      id: 'user-1',
      name: 'Mario',
      email: 'mario@mushroom.kingdom',
      avatar_url: null,
      provider: 'local',
      onboarded: true,
    };

    expect(auth.isAuthenticated).toBe(true);

    await auth.logout(false);

    expect(auth.isAuthenticated).toBe(false);
    expect(auth.token).toBeNull();
    expect(auth.user).toBeNull();
    expect(localStorage.getItem('nextg_auth_token')).toBeNull();
  });
});
