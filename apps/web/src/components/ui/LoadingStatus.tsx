'use client';

import { useEffect, useState, type ReactNode } from 'react';

// The free API host sleeps when idle and can take up to a minute to wake.
export const SLOW_LOADING_DELAY_MS = 5_000;
export const SLOW_LOADING_MESSAGE =
  'The shop is waking up. This can take up to a minute on the first visit.';

interface LoadingStatusProps {
  className?: string;
  children: ReactNode;
}

export default function LoadingStatus({
  className,
  children,
}: LoadingStatusProps) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <p role="status" className={className}>
      {children}
      {slow && <span className="mt-2 block">{SLOW_LOADING_MESSAGE}</span>}
    </p>
  );
}
