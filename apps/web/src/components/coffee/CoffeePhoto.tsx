'use client';

import { useState } from 'react';
import Image from 'next/image';

interface CoffeePhotoProps {
  source?: string;
  name: string;
}

export default function CoffeePhoto({ source, name }: CoffeePhotoProps) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const imageSource = source?.trim();

  const isSupportedSource =
    Boolean(imageSource) &&
    (/^https?:\/\//i.test(imageSource ?? '') ||
      (imageSource?.startsWith('/') && !imageSource.startsWith('//')));

  if (!imageSource || !isSupportedSource || failedSource === imageSource) {
    return (
      <div
        aria-hidden="true"
        className="flex h-full flex-col items-center justify-center gap-2 bg-cafe-soft text-cafe-muted"
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="h-10 w-10"
        >
          <path
            d="M14 25h29v13a14.5 14.5 0 0 1-29 0V25Z"
            strokeLinejoin="round"
          />
          <path
            d="M43 28h5a7 7 0 0 1 0 14h-6M10 54h39M23 10c-5 5 5 6 0 11M34 8c-5 5 5 7 0 12"
            strokeLinecap="round"
          />
        </svg>

        <span className="px-2 text-center text-[10px] uppercase tracking-widest">
          Photo unavailable
        </span>
      </div>
    );
  }

  return (
    <Image
      src={imageSource}
      alt={name}
      fill
      unoptimized
      sizes="(max-width: 399px) 100vw, (max-width: 1023px) 50vw, 33vw"
      onError={() => setFailedSource(imageSource)}
      className="object-cover"
    />
  );
}
