'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { requestVerificationEmail } from '@/lib/api/auth';

export default function EmailVerificationPrompt({
  ticket,
  email,
  onBack,
}: {
  ticket: string;
  email: string;
  onBack?: () => void;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function send() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await requestVerificationEmail(ticket);
      setMessage(
        result.alreadyVerified
          ? 'This email is already verified. Sign in to continue.'
          : 'Verification email requested. Check your inbox and Spam folder, and use the newest link.',
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Unable to request a verification email.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="space-y-4" aria-label="Email verification">
      <p className="break-words text-cafe-muted">
        Verify <strong className="text-cafe-espresso">{email}</strong> before
        continuing. Links expire after 30 minutes.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void send()}
        className="min-h-12 rounded-full bg-cafe-primary px-5 text-cafe-on-primary disabled:opacity-50"
      >
        {busy ? 'Requesting link...' : 'Send verification link'}
      </button>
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
      <p>
        {onBack ? (
          <button type="button" className="text-sm underline" onClick={onBack}>
            Back to sign in
          </button>
        ) : (
          <Link href="/login/" className="text-sm underline">
            Back to sign in
          </Link>
        )}
      </p>
    </section>
  );
}
