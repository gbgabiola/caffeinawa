'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth/AuthProvider';
import { ThemeSwitch } from '@/components/theme/ThemeSwitch';
import AdminNav, { adminSection } from './AdminNav';

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { customer, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const element = dialog.current!;
    const origin = trigger.current;
    const previous = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    closeOnDesktop();
    return () => {
      desktop.removeEventListener('change', closeOnDesktop);
      element.close();
      document.body.style.overflow = previous;
      if (!desktop.matches) origin?.focus();
    };
  }, [open]);

  function identity() {
    return (
      <div className="border-t border-cafe-border px-5 py-4">
        <p className="truncate text-sm font-semibold text-cafe-espresso">
          {customer?.name || 'Administrator'}
        </p>
        <p className="mt-1 truncate text-xs text-cafe-muted">Administrator</p>
        <button
          type="button"
          onClick={() => {
            logout();
            router.replace('/');
          }}
          className="mt-3 min-h-11 text-sm text-cafe-muted hover:text-cafe-espresso"
        >
          Sign out
        </button>
      </div>
    );
  }
  function brand() {
    return (
      <Link
        href="/admin"
        onClick={() => setOpen(false)}
        className="flex items-center gap-3 px-5 py-5"
      >
        <Image
          src="/images/caffeinawa-logo.webp"
          alt=""
          width={56}
          height={56}
          unoptimized
          className="brand-logo h-14 w-14 object-contain"
        />
        <span>
          <span className="block font-semibold text-cafe-espresso">
            Caffeinawa
          </span>
          <span className="text-xs text-cafe-muted">Admin workspace</span>
        </span>
      </Link>
    );
  }

  return (
    <div className="min-h-dvh flex-1 bg-cafe-cream lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside
        aria-label="Workspace sidebar"
        className="sticky top-0 hidden h-dvh flex-col border-r border-cafe-border bg-cafe-paper lg:flex"
      >
        {brand()}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
          <AdminNav />
        </div>
        {identity()}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-20 items-center justify-between gap-3 border-b border-cafe-border bg-cafe-paper px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={trigger}
              type="button"
              aria-label="Open admin navigation"
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-cafe-border text-cafe-espresso lg:hidden"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <p className="truncate text-sm text-cafe-muted">
              <span className="hidden sm:inline">
                Workspace{' '}
                <span className="mx-2" aria-hidden="true">
                  /
                </span>
              </span>
              <span className="font-medium text-cafe-espresso">
                {adminSection(pathname ?? '/admin')?.label ?? 'Administration'}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-4">
            <Link
              href="/"
              className="text-sm font-medium text-cafe-muted hover:text-cafe-espresso"
            >
              View site <span aria-hidden="true">↗</span>
            </Link>
            <ThemeSwitch />
          </div>
        </header>
        <section className="min-w-0">{children}</section>
      </div>
      {open && (
        <dialog
          ref={dialog}
          aria-label="Admin menu"
          aria-modal="true"
          onKeyDown={(event) => {
            if (event.key !== 'Tab') return;
            const controls = [
              ...event.currentTarget.querySelectorAll<HTMLElement>(
                'button:not(:disabled), a[href]',
              ),
            ].filter((element) => element.tabIndex >= 0);
            const first = controls[0],
              last = controls.at(-1);
            if (!first || !last) return;
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first.focus();
            }
          }}
          onCancel={(event) => {
            event.preventDefault();
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
          className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,90vw)] max-w-none border-0 bg-cafe-paper p-0 text-cafe-espresso backdrop:bg-black/45"
        >
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-cafe-border">
              {brand()}
              <button
                type="button"
                aria-label="Close admin navigation"
                onClick={() => setOpen(false)}
                className="mr-3 h-11 w-11 shrink-0 text-2xl"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-5">
              <AdminNav onNavigate={() => setOpen(false)} />
            </div>
            {identity()}
          </div>
        </dialog>
      )}
    </div>
  );
}
