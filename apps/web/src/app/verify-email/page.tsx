'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import { useAuth } from '@/components/auth/AuthProvider';
import { confirmEmail } from '@/lib/api/auth';

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}
const snapshot = () => window.location.hash;
const serverSnapshot = () => '';

export default function VerifyEmailPage() {
  const hash = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  const { logout } = useAuth();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    if (pending.current || !/^[a-f0-9]{64}$/.test(token)) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await confirmEmail(token);
      setVerified(true);
      window.history.replaceState(null, '', window.location.pathname);
      logout();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Unable to verify your email.',
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <AuthShell
      eyebrow="Your account"
      title={verified ? 'Email verified.' : 'Verify your email.'}
      description={
        verified
          ? 'Sign in with your verified email to continue.'
          : 'Confirm this address for your Caffeinawa account.'
      }
    >
      {!verified && (
        <>
          <p className="mb-5 text-sm text-cafe-muted">
            Open the newest link from your email, then select Verify email. If
            you did not request this, close this page.
          </p>
          <button
            type="button"
            disabled={busy || !/^[a-f0-9]{64}$/.test(token)}
            onClick={() => void confirm()}
            className="min-h-12 rounded-full bg-cafe-primary px-5 text-cafe-on-primary disabled:opacity-50"
          >
            {busy ? 'Verifying...' : 'Verify email'}
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-status-error">
          {error}
        </p>
      )}
      <p className="mt-5">
        <Link href="/login/" className="underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
