'use client';

import { useState, type ComponentProps } from 'react';
import Link from 'next/link';

import AuthChallenge, {
  type ChallengeState,
} from '@/components/auth/AuthChallenge';
import AuthShell from '@/components/auth/AuthShell';
import FormField from '@/components/ui/FormField';
import { requestPasswordReset } from '@/lib/api/auth';
import { userErrorMessage } from '@/lib/user-error';

type FormSubmitHandler = NonNullable<ComponentProps<'form'>['onSubmit']>;

const inputClassName =
  'mt-2 min-h-12 w-full rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-base text-cafe-espresso placeholder:text-cafe-muted';
const buttonClassName =
  'flex min-h-12 w-full items-center justify-center rounded-full bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:cursor-wait disabled:opacity-50';
const linkClassName =
  'inline-block py-2 font-semibold text-cafe-accent underline underline-offset-4';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [requestedFor, setRequestedFor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [challenge, setChallenge] = useState<ChallengeState>({ ready: false });
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit: FormSubmitHandler = async (event) => {
    event.preventDefault();
    if (isSubmitting || !challenge.ready) return;

    setError('');
    setRequestedFor(null);
    setIsSubmitting(true);
    try {
      await requestPasswordReset({
        email: email.trim(),
        turnstileToken: challenge.token,
      });
      setRequestedFor(email.trim());
    } catch (cause) {
      setError(
        userErrorMessage(cause, 'Unable to request a link. Please try again.'),
      );
    } finally {
      setChallenge({ ready: false });
      setChallengeAttempt((value) => value + 1);
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Your account"
      title="Forgot your password?"
      description="Enter the email address you signed up with and we’ll send you a link to choose a new one."
    >
      {requestedFor && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-status-success-border bg-status-success-soft px-4 py-3 text-sm leading-6 text-status-success"
        >
          <p className="font-semibold">Check your inbox.</p>
          <p className="mt-1 break-words">
            If {requestedFor} has an account, a link is on its way. It expires
            in 30 minutes. If it doesn’t arrive in a few minutes, check your
            spam folder, then request another.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <FormField htmlFor="email" label="Email address">
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={255}
            disabled={isSubmitting}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClassName}
          />
        </FormField>

        <AuthChallenge
          key={challengeAttempt}
          action="password_reset"
          onChange={setChallenge}
        />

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
          disabled={isSubmitting || !challenge.ready}
          className={buttonClassName}
        >
          {isSubmitting
            ? 'Sending...'
            : requestedFor
              ? 'Send another link'
              : 'Send reset link'}
        </button>
      </form>

      <p className="mt-7 text-center text-sm leading-7 text-cafe-muted">
        Remembered it?{' '}
        <Link href="/login" className={linkClassName}>
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
