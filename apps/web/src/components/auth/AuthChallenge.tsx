'use client';

import { useEffect, useRef, useState } from 'react';
import Script from 'next/script';

export interface ChallengeState {
  ready: boolean;
  token?: string;
}
interface Turnstile {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      theme: 'auto';
      size: 'compact';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ): string;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export default function AuthChallenge({
  action,
  onChange,
  onPasswordResetAvailable,
}: {
  action: 'login' | 'register' | 'password_reset';
  onChange: (state: ChallengeState) => void;
  /** Pass a stable function, such as a state setter. */
  onPasswordResetAvailable?: (available: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const slowNotice = window.setTimeout(() => setSlow(true), 10000);
    void (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/security`, {
          cache: 'no-store',
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(75000),
          ]),
        });
        if (!response.ok) throw new Error();
        const value: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (!value || typeof value !== 'object' || !('enabled' in value))
          throw new Error();
        // Older API versions leave this out, which means unavailable.
        onPasswordResetAvailable?.(
          'passwordResetAvailable' in value &&
            value.passwordResetAvailable === true,
        );
        if (value.enabled === false) {
          onChange({ ready: true });
          setLoading(false);
          return;
        }
        if (
          value.enabled !== true ||
          !('siteKey' in value) ||
          typeof value.siteKey !== 'string' ||
          !value.siteKey.trim()
        )
          throw new Error();
        setSiteKey(value.siteKey);
      } catch {
        if (!controller.signal.aborted) {
          setError('Unable to load the security check. Please retry.');
          setLoading(false);
        }
      } finally {
        window.clearTimeout(slowNotice);
      }
    })();
    return () => {
      window.clearTimeout(slowNotice);
      controller.abort();
    };
  }, [attempt, onChange, onPasswordResetAvailable]);

  useEffect(() => {
    const target = container.current;
    if (!siteKey || !scriptReady || !target || !window.turnstile) return;
    const api = window.turnstile;
    let id: string | undefined;
    let active = true;
    // Skip transient mounts before initializing the third-party widget.
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        id = api.render(target, {
          sitekey: siteKey,
          action,
          theme: 'auto',
          size: 'compact',
          callback: (token) => {
            if (active) {
              setError('');
              setLoading(false);
              onChange({ ready: true, token });
            }
          },
          'expired-callback': () => {
            if (active) {
              onChange({ ready: false });
              setError('Security check expired. Please complete it again.');
            }
          },
          'error-callback': () => {
            if (active) {
              onChange({ ready: false });
              setLoading(false);
              setError('Security check unavailable. Please retry.');
            }
          },
        });
      } catch {
        setError('Security check unavailable. Please retry.');
        setLoading(false);
      }
    });
    return () => {
      active = false;
      if (id !== undefined) api.remove(id);
    };
  }, [action, siteKey, scriptReady, onChange]);

  useEffect(() => {
    if (!siteKey || window.turnstile) return;
    const deadline = window.setTimeout(() => {
      onChange({ ready: false });
      setLoading(false);
      setError('Security check unavailable. Please retry.');
    }, 10000);
    return () => window.clearTimeout(deadline);
  }, [siteKey, scriptReady, onChange]);

  return (
    <div>
      {siteKey && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          strategy="afterInteractive"
          onReady={() => {
            setScriptReady(true);
            setLoading(false);
          }}
          onError={() => {
            onChange({ ready: false });
            setLoading(false);
            setError('Security check unavailable. Please retry.');
          }}
        />
      )}
      <div ref={container} />
      {loading && (
        <p role="status" className="text-sm text-cafe-muted">
          {slow
            ? 'The server is taking longer to respond. Please wait while the security check loads.'
            : 'Loading security check...'}
        </p>
      )}
      {error && (
        <div>
          <p role="alert" className="text-sm text-status-error">
            {error}
          </p>
          <button
            type="button"
            className="mt-2 text-sm underline"
            onClick={() => {
              onChange({ ready: false });
              setLoading(true);
              setSlow(false);
              setError('');
              setSiteKey(null);
              setAttempt((value) => value + 1);
            }}
          >
            Retry security check
          </button>
        </div>
      )}
    </div>
  );
}
