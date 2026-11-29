'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navigation = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/customers', label: 'Customers' },
  { href: '/admin/orders', label: 'Orders' },
  { href: '/admin/payments', label: 'Payments' },
  {
    href: '/admin/payments/reconciliation',
    label: 'Reconciliation',
  },
  { href: '/admin/coffees', label: 'Coffee' },
  { href: '/admin/settings', label: 'Site details' },
] as const;

export default function AdminNav() {
  const pathname = usePathname();

  return (
    <aside className="w-full shrink-0 border-b border-cafe-border bg-cafe-paper lg:min-h-[calc(100vh-65px)] lg:w-64 lg:border-b-0 lg:border-r">
      <div className="p-4 lg:sticky lg:top-0">
        <div className="mb-4 px-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-cafe-muted">Administration</p>
        </div>

        <nav aria-label="Admin navigation" className="flex gap-1 overflow-x-auto lg:flex-col">
          {navigation.map(item => {
            const isActive =
              pathname === item.href ||
              (item.href !== '/admin' &&
                pathname.startsWith(`${item.href}/`) &&
                !navigation.some(
                  other =>
                    other.href !== item.href &&
                    other.href.startsWith(`${item.href}/`) &&
                    (pathname === other.href || pathname.startsWith(`${other.href}/`)),
                ));

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive ? 'bg-cafe-primary text-cafe-on-primary' : 'text-cafe-brown hover:bg-cafe-soft'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
