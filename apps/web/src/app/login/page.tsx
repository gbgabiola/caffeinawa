'use client';

import { Suspense, useEffect, useState, type ComponentProps } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '@/components/auth/AuthProvider';
import AuthShell from '@/components/auth/AuthShell';
import EmailVerificationPrompt from '@/components/auth/EmailVerificationPrompt';
import AuthChallenge, {
  type ChallengeState,
} from '@/components/auth/AuthChallenge';
import FormField from '@/components/ui/FormField';
import PasswordInput from '@/components/ui/PasswordInput';
import { AuthRequestError } from '@/lib/api/auth';
import { getSafeReturnPath } from '@/lib/auth-redirect';

type FormSubmitHandler = NonNullable<ComponentProps<'form'>['onSubmit']>;

const inputClassName =
  'mt-2 min-h-12 w-full rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 text-base text-cafe-espresso placeholder:text-cafe-muted';

function SessionLoading() {
  return (
    <main className="flex flex-1 items-center justify-center bg-cafe-cream px-5 py-16">
      <p role="status" className="text-sm text-cafe-muted">
        Checking your session...
      </p>
    </main>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, isAuthenticated, isLoading } = useAuth();

  const destination = getSafeReturnPath(searchParams.get('next'));
  const registrationCompleted = searchParams.get('registered') === '1';

  const registerHref = `/register?next=${encodeURIComponent(destination)}`;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [verificationTicket, setVerificationTicket] = useState<string | null>(
    null,
  );
  const [challenge, setChallenge] = useState<ChallengeState>({ ready: false });
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [canResetPassword, setCanResetPassword] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(destination);
    }
  }, [destination, isAuthenticated, isLoading, router]);

  const handleSubmit: FormSubmitHandler = async (event) => {
    event.preventDefault();

    if (isSubmitting || !challenge.ready) return;

    setError('');
    setIsSubmitting(true);

    try {
      await login({
        email: email.trim(),
        password,
        turnstileToken: challenge.token,
      });

      // AuthProvider updates authentication state.
      // The effect above handles navigation.
    } catch (error) {
      if (error instanceof AuthRequestError && error.verificationTicket)
        setVerificationTicket(error.verificationTicket);
      setError(
        error instanceof AuthRequestError
          ? error.message
          : 'Unable to sign in. Check your email and password, then try again.',
      );
    } finally {
      setChallenge({ ready: false });
      setChallengeAttempt((value) => value + 1);
      setIsSubmitting(false);
    }
  };

  if (isLoading || isAuthenticated) {
    return <SessionLoading />;
  }

  if (verificationTicket)
    return (
      <AuthShell
        eyebrow="One more step"
        title="Verify your email."
        description="Confirm that this email address belongs to you."
      >
        <EmailVerificationPrompt
          ticket={verificationTicket}
          email={email.trim()}
          onBack={() => {
            setVerificationTicket(null);
            setError('');
          }}
        />
      </AuthShell>
    );

  return (
    <AuthShell
      eyebrow="Your usual awaits"
      title="Welcome back."
      description="Sign in to pick up where you left off."
    >
      {registrationCompleted && (
        <p
          role="status"
          className="mb-6 rounded-xl border border-status-success-border bg-status-success-soft px-4 py-3 text-sm leading-6 text-status-success"
        >
          Your account has been created. Sign in to continue.
        </p>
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
            disabled={isSubmitting}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={inputClassName}
          />
        </FormField>

        <FormField htmlFor="password" label="Password">
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            required
            disabled={isSubmitting}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClassName}
          />
        </FormField>

        <AuthChallenge
          key={challengeAttempt}
          action="login"
          onChange={setChallenge}
          onPasswordResetAvailable={setCanResetPassword}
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
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-cafe-primary px-5 text-sm font-semibold text-cafe-on-primary hover:bg-cafe-primary-hover disabled:cursor-wait disabled:opacity-50"
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      {canResetPassword && (
        <p className="mt-5 text-center text-sm">
          <Link
            href="/forgot-password"
            className="inline-block py-2 font-semibold text-cafe-accent underline underline-offset-4"
          >
            Forgot your password?
          </Link>
        </p>
      )}

      <p className="mt-3 text-center text-sm leading-7 text-cafe-muted">
        New to Caffeinawa?{' '}
        <Link
          href={registerHref}
          className="inline-block py-2 font-semibold text-cafe-accent underline underline-offset-4"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<SessionLoading />}>
      <LoginContent />
    </Suspense>
  );
}
