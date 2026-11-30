import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TurnstileService } from './turnstile.service.js';

const fetchMock = vi.fn<typeof fetch>();
const service = new TurnstileService();
beforeEach(() => {
  vi.stubEnv('TURNSTILE_ENABLED', 'true');
  vi.stubEnv('TURNSTILE_SITE_KEY', 'public-site-key');
  vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-test-secret');
  vi.stubEnv('WEB_URL', 'https://caffeinawa.pages.dev');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const success = {
  success: true,
  hostname: 'caffeinawa.pages.dev',
  action: 'register',
};

describe('Turnstile verification', () => {
  it('exposes only the public key', () => {
    expect(service.configuration()).toEqual({
      enabled: true,
      siteKey: 'public-site-key',
    });
    expect(JSON.stringify(service.configuration())).not.toContain(
      'private-test-secret',
    );
  });
  it('allows explicitly disabled local configuration without provider calls', async () => {
    vi.stubEnv('TURNSTILE_ENABLED', 'false');
    await service.verify(undefined, 'login');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(service.configuration()).toEqual({ enabled: false, siteKey: null });
  });
  it.each([undefined, '', ' ', 'x'.repeat(2049)])(
    'rejects absent or oversized tokens without calling the provider',
    async (token) => {
      await expect(service.verify(token, 'register')).rejects.toMatchObject({
        status: 400,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
  it('verifies with the fixed provider endpoint and bounded timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(Response.json(success));
    await service.verify('challenge-token', 'register');
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    );
    expect(init?.method).toBe('POST');
    expect((init!.body as URLSearchParams).get('response')).toBe(
      'challenge-token',
    );
    expect(timeout).toHaveBeenCalledWith(5000);
  });
  it.each([
    { ...success, success: false, 'error-codes': ['timeout-or-duplicate'] },
    { ...success, success: 'true' },
    { ...success, hostname: 'attacker.example' },
    { ...success, action: 'login' },
    { success: true },
  ])('rejects invalid, replayed or mismatched challenges', async (result) => {
    fetchMock.mockResolvedValue(Response.json(result));
    await expect(
      service.verify('challenge-token', 'register'),
    ).rejects.toMatchObject({ status: 400 });
  });
  it.each(['network', 'http', 'json'])(
    'fails closed on %s failures without leaking provider details',
    async (failure) => {
      if (failure === 'network')
        fetchMock.mockRejectedValue(new Error('secret provider error'));
      else
        fetchMock.mockResolvedValue(
          new Response('secret provider error', {
            status: failure === 'http' ? 500 : 200,
          }),
        );
      const error = await service
        .verify('challenge-token', 'register')
        .catch((error) => error);
      expect(error).toMatchObject({ status: 503 });
      expect(JSON.stringify(error)).not.toContain('secret provider error');
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );
});
