'use client';
import { useRef, useState, type FormEvent } from 'react';
import {
  getVerificationTicket,
  requestEmailChange,
  type LoginCustomer,
} from '@/lib/api/auth';
import PasswordInput from '@/components/ui/PasswordInput';
import EmailVerificationPrompt from './EmailVerificationPrompt';

export default function AccountEmailVerification({
  customer,
  accessToken,
}: {
  customer: LoginCustomer;
  accessToken: string;
}) {
  const pending = useRef(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  if (!customer.emailVerificationAvailable) return null;
  async function verifyCurrent() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await getVerificationTicket(accessToken);
      if (!result.verificationTicket)
        throw Error('Unable to start verification.');
      setTicket(result.verificationTicket);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to start verification.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await requestEmailChange(accessToken, email.trim(), password);
      setPassword('');
      setMessage(
        'Verification email requested for the new address. Your current email stays active until you confirm the newest link.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to request the email change.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const input =
    'mt-2 min-h-12 w-full rounded-xl border border-cafe-border bg-cafe-paper px-4 py-3 disabled:opacity-50';
  return (
    <section
      aria-labelledby="email-security-heading"
      className="mt-6 space-y-5 rounded-2xl border border-cafe-border bg-cafe-paper p-6"
    >
      <h2 id="email-security-heading" className="font-display text-2xl">
        Email security
      </h2>
      <p className="text-sm text-cafe-muted">
        {customer.emailVerified
          ? 'Your current email is verified.'
          : 'Your current email is not verified.'}
      </p>
      {!customer.emailVerified &&
        (ticket ? (
          <EmailVerificationPrompt ticket={ticket} email={customer.email} />
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void verifyCurrent()}
            className="min-h-11 rounded-full border border-cafe-border px-4 disabled:opacity-50"
          >
            Verify current email
          </button>
        ))}
      <form onSubmit={change} className="space-y-4">
        <h3 className="font-semibold">Change email</h3>
        <p className="text-sm text-cafe-muted">
          Your password and confirmation of the new address are required.
        </p>
        <label className="block text-sm" htmlFor="new-email">
          New email address
          <input
            id="new-email"
            type="email"
            autoComplete="email"
            maxLength={255}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
            className={input}
          />
        </label>
        <div className="text-sm">
          <label htmlFor="email-change-password">Current password</label>
          <PasswordInput
            id="email-change-password"
            autoComplete="current-password"
            maxLength={128}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            className={input}
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-12 rounded-full bg-cafe-primary px-5 text-cafe-on-primary disabled:opacity-50"
        >
          {busy ? 'Requesting...' : 'Send confirmation link'}
        </button>
      </form>
      {message && (
        <p role="status" className="text-sm text-cafe-muted">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-status-error">
          {error}
        </p>
      )}
    </section>
  );
}
