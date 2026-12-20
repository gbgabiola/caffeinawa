import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import VerifyEmailPage from '@/app/verify-email/page';
import EmailVerificationPrompt from './EmailVerificationPrompt';
import AccountEmailVerification from './AccountEmailVerification';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  confirm: vi.fn(),
  request: vi.fn(),
  ticket: vi.fn(),
  change: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ logout: mocks.logout }),
}));
vi.mock('@/lib/api/auth', () => ({
  confirmEmail: mocks.confirm,
  requestVerificationEmail: mocks.request,
  getVerificationTicket: mocks.ticket,
  requestEmailChange: mocks.change,
}));
beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  window.history.replaceState(null, '', '/');
});
afterEach(() => window.history.replaceState(null, '', '/'));
const customer = {
  id: 'customer',
  name: 'Customer',
  email: 'old@example.test',
  role: 'CUSTOMER' as const,
  emailVerified: true,
  emailVerificationAvailable: true,
};

describe('Email ownership interface', () => {
  it('requires an explicit confirmation, prevents duplicate requests and clears the consumed link', async () => {
    const token = 'a'.repeat(64);
    window.history.replaceState(null, '', '/verify-email/#token=' + token);
    let finish!: () => void;
    mocks.confirm.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const user = userEvent.setup();
    render(<VerifyEmailPage />);
    expect(mocks.confirm).not.toHaveBeenCalled();
    const button = screen.getByRole('button', { name: 'Verify email' });
    await user.dblClick(button);
    expect(mocks.confirm).toHaveBeenCalledOnce();
    expect(mocks.confirm).toHaveBeenCalledWith(token);
    await act(async () => finish());
    expect(
      screen.getByRole('heading', { name: 'Email verified.' }),
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(mocks.logout).toHaveBeenCalledOnce();
  });
  it('never claims success for an invalid, expired or failed link', async () => {
    window.history.replaceState(
      null,
      '',
      '/verify-email/#token=' + 'b'.repeat(64),
    );
    mocks.confirm.mockRejectedValue(new Error('Invalid or expired link.'));
    render(<VerifyEmailPage />);
    await userEvent.click(screen.getByRole('button', { name: 'Verify email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid or expired',
    );
    expect(
      screen.queryByRole('heading', { name: 'Email verified.' }),
    ).not.toBeInTheDocument();
    expect(mocks.logout).not.toHaveBeenCalled();
    expect(mocks.confirm).toHaveBeenCalledOnce();
  });
  it('does not send malformed link tokens', () => {
    window.history.replaceState(null, '', '/verify-email/#token=invalid');
    render(<VerifyEmailPage />);
    expect(screen.getByRole('button', { name: 'Verify email' })).toBeDisabled();
    expect(mocks.confirm).not.toHaveBeenCalled();
  });
  it('requests email only after the user asks and preserves ambiguous errors for a manual retry', async () => {
    mocks.request
      .mockRejectedValueOnce(new Error('Check your inbox before retrying.'))
      .mockResolvedValueOnce({ requested: true });
    render(
      <EmailVerificationPrompt
        ticket="limited-ticket"
        email="customer@example.test"
      />,
    );
    expect(mocks.request).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Send verification link' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check your inbox',
    );
    expect(mocks.request).toHaveBeenCalledOnce();
    await userEvent.click(
      screen.getByRole('button', { name: 'Send verification link' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Verification email requested',
    );
    expect(mocks.request).toHaveBeenLastCalledWith('limited-ticket');
  });
  it('lets an existing signed-in account obtain a limited verification ticket', async () => {
    mocks.ticket.mockResolvedValue({ verificationTicket: 'limited-ticket' });
    render(
      <AccountEmailVerification
        customer={{ ...customer, emailVerified: false }}
        accessToken="access-token"
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Verify current email' }),
    );
    expect(
      await screen.findByRole('button', { name: 'Send verification link' }),
    ).toBeInTheDocument();
    expect(mocks.ticket).toHaveBeenCalledWith('access-token');
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it('requires the current password for an email change and keeps the old address until confirmation', async () => {
    mocks.change.mockResolvedValue({ requested: true });
    render(
      <AccountEmailVerification
        customer={customer}
        accessToken="access-token"
      />,
    );
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText('New email address'),
      'new@example.test',
    );
    await user.type(
      screen.getByLabelText('Current password'),
      'TestPassword123!',
    );
    await user.click(
      screen.getByRole('button', { name: 'Send confirmation link' }),
    );
    await waitFor(() =>
      expect(mocks.change).toHaveBeenCalledWith(
        'access-token',
        'new@example.test',
        'TestPassword123!',
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent(
      'current email stays active',
    );
    expect(screen.getByLabelText('Current password')).toHaveValue('');
    expect(customer.email).toBe('old@example.test');
  });
});
