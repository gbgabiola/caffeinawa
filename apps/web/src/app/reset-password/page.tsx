'use client';

import { useState, useSyncExternalStore, type ComponentProps } from 'react';
import Link from 'next/link';

import { useAuth } from '@/components/auth/AuthProvider';
import AuthShell from '@/components/auth/AuthShell';
import FormField from '@/components/ui/FormField';
import PasswordInput from '@/components/ui/PasswordInput';
import { resetPassword } from '@/lib/api/auth';
import { userErrorMessage } from '@/lib/user-error';

type FormSubmitHandler = NonNullable<ComponentProps<'form'>['onSubmit']>;

const inputClassName =
  'mt-2 min-h-12 w-full rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-base text-cafe-espresso placeholder:text-cafe-muted';
const buttonClassName =
  'flex min-h-12 w-full items-center justify-center rounded-full bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:cursor-wait disabled:opacity-50';
const linkClassName =
  'inline-block py-2 font-semibold text-cafe-accent underline underline-offset-4';

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
const snapshot = () => window.location.hash;
// The static page cannot see the fragment, so the link is unknown until it loads.
const serverSnapshot = () => null;

export default function ResetPasswordPage() {
  const hash = useSyncExternalStore<string | null>(
    subscribe,
    snapshot,
    serverSnapshot,
  );
  const token = new URLSearchParams(hash?.slice(1)).get('token') ?? '';
  const { logout } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changed, setChanged] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit: FormSubmitHandler = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    setError('');
    if (password !== confirmPassword) {
      setError('Your passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await resetPassword(token, password);
      setChanged(true);
      window.history.replaceState(null, '', window.location.pathname);
      logout();
    } catch (cause) {
      setError(
        userErrorMessage(
          cause,
          'Unable to change your password. Please try again.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (changed)
    return (
      <AuthShell
        eyebrow="Your account"
        title="Password changed."
        description="Sign in with your new password to continue."
      >
        <p role="status" className="sr-only">
          Your password has been changed.
        </p>
        <Link href="/login" className={buttonClassName}>
          Sign in
        </Link>
      </AuthShell>
    );

  if (hash !== null && !/^[a-f0-9]{64}$/.test(token))
    return (
      <AuthShell
        eyebrow="Your account"
        title="This link isn’t complete."
        description="Open the newest link from your email, or request another one."
      >
        <Link href="/forgot-password" className={buttonClassName}>
          Request a new link
        </Link>
      </AuthShell>
    );

  return (
    <AuthShell
      eyebrow="Your account"
      title="Choose a new password."
      description="You’ll be signed out everywhere and can sign in again with your new password."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <FormField
          htmlFor="password"
          label="New password"
          description="Use between 8 and 128 characters."
        >
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            disabled={isSubmitting}
            aria-describedby="password-description"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClassName}
          />
        </FormField>

        <FormField htmlFor="confirmPassword" label="Confirm new password">
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={128}
            disabled={isSubmitting}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className={inputClassName}
          />
        </FormField>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-status-error-border bg-status-error-soft px-4 py-3 text-sm leading-6 text-status-error"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting || hash === null}
          className={buttonClassName}
        >
          {isSubmitting ? 'Changing password...' : 'Change password'}
        </button>
      </form>

      <p className="mt-7 text-center text-sm leading-7 text-cafe-muted">
        Link not working?{' '}
        <Link href="/forgot-password" className={linkClassName}>
          Request a new one
        </Link>
      </p>
    </AuthShell>
  );
}
