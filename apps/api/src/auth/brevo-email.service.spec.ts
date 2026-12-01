import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrevoEmailService } from './brevo-email.service.js';
const service = new BrevoEmailService();
const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('BREVO_API_KEY', 'private-test-key');
  vi.stubEnv('EMAIL_FROM_NAME', 'Caffeinawa');
  vi.stubEnv('EMAIL_FROM_ADDRESS', 'sender@example.test');
  vi.stubEnv('WEB_URL', 'https://caffeinawa.pages.dev');
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe('Brevo verification delivery', () => {
  it('sends a one-use fragment link with a bounded request and no API key in the body', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    fetchMock.mockResolvedValue(
      Response.json({ messageId: 'test-message' }, { status: 201 }),
    );
    await service.sendVerification('customer@example.test', 'a'.repeat(64));
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    const body = JSON.parse(options!.body as string);
    expect(body.textContent).toContain(
      'https://caffeinawa.pages.dev/verify-email/#token=' + 'a'.repeat(64),
    );
    expect(body.textContent).not.toContain('private-test-key');
    expect(body.to).toEqual([{ email: 'customer@example.test' }]);
    expect(timeout).toHaveBeenCalledWith(8000);
  });
  it.each([401, 429, 500, 200])(
    'rejects provider status %s without exposing its response or retrying',
    async (status) => {
      fetchMock.mockResolvedValue(
        Response.json({ message: 'private provider details' }, { status }),
      );
      const error = await service
        .sendVerification('customer@example.test', 'token')
        .catch((error) => error);
      expect(error).toMatchObject({ status: 503 });
      expect(JSON.stringify(error)).not.toContain('private provider details');
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );
  it.each([{}, { messageId: null }, { messageId: '' }])(
    'rejects malformed accepted responses',
    async (value) => {
      fetchMock.mockResolvedValue(Response.json(value, { status: 201 }));
      await expect(
        service.sendVerification('customer@example.test', 'token'),
      ).rejects.toMatchObject({ status: 503 });
    },
  );
  it('does not retry ambiguous network failures', async () => {
    fetchMock.mockRejectedValue(new Error('network timeout'));
    await expect(
      service.sendVerification('customer@example.test', 'token'),
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
