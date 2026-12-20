import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './login/page';
import RegisterPage from './register/page';
import { AuthRequestError } from '@/lib/api/auth';

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ ...mocks, isAuthenticated: false, isLoading: false }),
}));
vi.mock('next/script', () => ({
  default: ({ onReady }: { onReady: () => void }) => (
    <button type="button" onClick={onReady}>
      Load security script
    </button>
  ),
}));
const widget = vi.fn<NonNullable<Window['turnstile']>['render']>();
beforeEach(() => {
  mocks.login.mockReset();
  mocks.register.mockReset();
  mocks.replace.mockReset();
  widget.mockReset();
  widget.mockReturnValue('widget');
  window.turnstile = { render: widget, remove: vi.fn() };
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(Response.json({ enabled: true, siteKey: 'public' })),
      ),
  );
});
afterEach(() => {
  delete window.turnstile;
  vi.unstubAllGlobals();
});

describe.each([
  { Page: LoginPage, action: 'login', button: 'Sign in', request: mocks.login },
  {
    Page: RegisterPage,
    action: 'register',
    button: 'Create account',
    request: mocks.register,
  },
])('$action challenge integration', ({ Page, action, button, request }) => {
  it('blocks unsolved submissions, sends the token, and requires a fresh challenge after failure', async () => {
    request.mockRejectedValueOnce(new Error('failed'));
    const user = userEvent.setup();
    render(<Page />);
    await user.type(
      screen.getByLabelText('Email address'),
      'customer@example.com',
    );
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'TestPassword123!',
    );
    if (action === 'register') {
      await user.type(screen.getByLabelText('Name'), 'Customer');
      await user.type(
        screen.getByLabelText('Confirm password'),
        'TestPassword123!',
      );
    }
    const submit = screen.getByRole('button', { name: button });
    expect(submit).toBeDisabled();
    await user.click(
      await screen.findByRole('button', { name: 'Load security script' }),
    );
    await waitFor(() => expect(widget).toHaveBeenCalledOnce());
    act(() => widget.mock.calls[0]![1].callback('challenge-1'));
    await user.click(submit);
    await waitFor(() => expect(request).toHaveBeenCalledOnce());
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        turnstileToken: 'challenge-1',
        email: 'customer@example.com',
      }),
    );
    await waitFor(() => expect(submit).toBeDisabled());
    expect(screen.getByLabelText('Email address')).toHaveValue(
      'customer@example.com',
    );
    expect(screen.getByLabelText('Password', { exact: true })).toHaveValue(
      'TestPassword123!',
    );
  });
  it('shows verification instead of authenticating an unverified account', async () => {
    if (action === 'login')
      request.mockRejectedValueOnce(
        new AuthRequestError(403, 'Verify your email.', 'limited-ticket'),
      );
    else
      request.mockResolvedValueOnce({
        id: 'new-customer',
        name: 'Customer',
        email: 'customer@example.com',
        verificationTicket: 'limited-ticket',
      });
    const user = userEvent.setup();
    render(<Page />);
    await user.type(
      screen.getByLabelText('Email address'),
      'customer@example.com',
    );
    await user.type(
      screen.getByLabelText('Password', { exact: true }),
      'TestPassword123!',
    );
    if (action === 'register') {
      await user.type(screen.getByLabelText('Name'), 'Customer');
      await user.type(
        screen.getByLabelText('Confirm password'),
        'TestPassword123!',
      );
    }
    await user.click(
      await screen.findByRole('button', { name: 'Load security script' }),
    );
    await waitFor(() => expect(widget).toHaveBeenCalledOnce());
    act(() => widget.mock.calls[0]![1].callback('challenge-token'));
    await user.click(screen.getByRole('button', { name: button }));
    expect(
      await screen.findByRole('button', { name: 'Send verification link' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Verify your email.' }),
    ).toBeInTheDocument();
    expect(mocks.replace).not.toHaveBeenCalled();
    if (action === 'login') {
      await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
      expect(screen.getByLabelText('Email address')).toHaveValue(
        'customer@example.com',
      );
      expect(
        screen.queryByRole('button', { name: 'Send verification link' }),
      ).not.toBeInTheDocument();
    }
  });
});
