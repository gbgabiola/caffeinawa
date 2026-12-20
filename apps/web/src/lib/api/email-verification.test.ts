import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmEmail,
  getVerificationTicket,
  requestVerificationEmail,
} from './auth';
const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
describe('Email verification API responses', () => {
  it.each([{}, { verified: false }, { verified: 'true' }])(
    'does not report verification success for a malformed response',
    async (result) => {
      fetchMock.mockResolvedValue(Response.json(result, { status: 201 }));
      await expect(confirmEmail('token')).rejects.toThrow(
        'Unable to confirm verification',
      );
    },
  );
  it('accepts only confirmed verification success', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ verified: true }, { status: 201 }),
    );
    await expect(confirmEmail('token')).resolves.toEqual({ verified: true });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/email/confirm'),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ token: 'token' }),
        cache: 'no-store',
      }),
    );
  });
  it('does not expose a provider error body or retry a failed send', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ message: 'private provider detail' }, { status: 503 }),
    );
    const error = await requestVerificationEmail('limited-ticket').catch(
      (error) => error,
    );
    expect(error.message).toContain('Check your inbox');
    expect(error.message).not.toContain('private provider');
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it('rejects absent or malformed limited tickets', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ verificationTicket: '' }, { status: 201 }),
    );
    await expect(getVerificationTicket('access-token')).rejects.toThrow(
      'Unable to start',
    );
  });
});
