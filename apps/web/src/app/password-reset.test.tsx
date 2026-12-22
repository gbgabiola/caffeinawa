import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ForgotPasswordPage from './forgot-password/page';
import LoginPage from './login/page';
import ResetPasswordPage from './reset-password/page';

const mocks = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({
    login: vi.fn(),
    logout: mocks.logout,
    isAuthenticated: false,
    isLoading: false,
  }),
}));

const token = 'a'.repeat(64);
const api = vi.fn<(path: string, body: unknown) => Response>();
let security: object;

beforeEach(() => {
  security = { enabled: false, siteKey: null, passwordResetAvailable: true };
  api.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      if (path.endsWith('/auth/security')) return Response.json(security);
      return api(path, JSON.parse(String(init?.body)));
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('Sign-in page', () => {
  it('links to password reset when the API offers it', async () => {
    render(<LoginPage />);

    expect(
      await screen.findByRole('link', { name: 'Forgot your password?' }),
    ).toHaveAttribute('href', '/forgot-password');
  });

  it('hides the link when the API does not offer password reset', async () => {
    security = { enabled: false, siteKey: null };
    render(<LoginPage />);

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled(),
    );
    expect(
      screen.queryByRole('link', { name: 'Forgot your password?' }),
    ).not.toBeInTheDocument();
  });
});

describe('Forgot password page', () => {
  async function submit(email = ' ana@example.test ') {
    render(<ForgotPasswordPage />);
    await userEvent.type(screen.getByLabelText('Email address'), email);
    const button = screen.getByRole('button', { name: 'Send reset link' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
  }

  it('requests a link without saying whether the account exists', async () => {
    api.mockReturnValue(Response.json({ requested: true }, { status: 201 }));
    await submit();

    expect(await screen.findByText('Check your inbox.')).toBeInTheDocument();
    expect(
      screen.getByText(/^If ana@example\.test has an account/),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledExactlyOnceWith('/api/auth/password/forgot', {
      email: 'ana@example.test',
    });
    expect(
      screen.getByRole('button', { name: 'Send another link' }),
    ).toBeInTheDocument();
  });

  it.each([
    [429, 'Too many attempts. Please wait a minute and try again.'],
    [503, 'Password reset is unavailable right now. Please try again later.'],
  ])('explains a %i response', async (status, message) => {
    api.mockReturnValue(Response.json({}, { status }));
    await submit();

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('Check your inbox.')).not.toBeInTheDocument();
  });
});

describe('Reset password page', () => {
  async function submit(password: string, confirmation = password) {
    render(<ResetPasswordPage />);
    await userEvent.type(screen.getByLabelText('New password'), password);
    await userEvent.type(
      screen.getByLabelText('Confirm new password'),
      confirmation,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Change password' }),
    );
  }

  it('changes the password, signs out and removes the token from the address', async () => {
    window.history.replaceState(null, '', `/reset-password/#token=${token}`);
    api.mockReturnValue(Response.json({ reset: true }, { status: 201 }));
    await submit('NewPassword456!');

    expect(
      await screen.findByRole('heading', { name: 'Password changed.' }),
    ).toBeInTheDocument();
    expect(api).toHaveBeenCalledExactlyOnceWith('/api/auth/password/reset', {
      token,
      password: 'NewPassword456!',
    });
    expect(mocks.logout).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe('');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login',
    );
  });

  it('does not send passwords that do not match', async () => {
    window.history.replaceState(null, '', `/reset-password/#token=${token}`);
    await submit('NewPassword456!', 'NewPassword457!');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your passwords do not match.',
    );
    expect(api).not.toHaveBeenCalled();
  });

  it('keeps the session and offers a new link when the link has expired', async () => {
    window.history.replaceState(null, '', `/reset-password/#token=${token}`);
    api.mockReturnValue(Response.json({}, { status: 400 }));
    await submit('NewPassword456!');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link is invalid, expired or already used.',
    );
    expect(mocks.logout).not.toHaveBeenCalled();
    expect(
      screen.getByRole('link', { name: 'Request a new one' }),
    ).toHaveAttribute('href', '/forgot-password');
  });

  it('asks for a new link when the address has no usable token', () => {
    window.history.replaceState(null, '', '/reset-password/#token=short');
    render(<ResetPasswordPage />);

    expect(
      screen.getByRole('link', { name: 'Request a new link' }),
    ).toHaveAttribute('href', '/forgot-password');
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });
});
