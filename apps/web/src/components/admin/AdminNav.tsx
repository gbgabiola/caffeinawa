'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface AdminItem {
  href: string;
  label: string;
  symbol: string;
}

const adminGroups: { label: string; items: AdminItem[] }[] = [
  {
    label: 'Workspace',
    items: [{ href: '/admin', label: 'Dashboard', symbol: 'overview' }],
  },
  {
    label: 'Content',
    items: [
      { href: '/admin/coffees', label: 'Drinks', symbol: 'drinks' },
      { href: '/admin/settings', label: 'Site details', symbol: 'site' },
    ],
  },
  {
    label: 'Sales',
    items: [
      { href: '/admin/orders', label: 'Orders', symbol: 'orders' },
      { href: '/admin/payments', label: 'Payments', symbol: 'payments' },
      {
        href: '/admin/payments/reconciliation',
        label: 'Payment checks',
        symbol: 'checks',
      },
    ],
  },
  {
    label: 'People',
    items: [
      { href: '/admin/customers', label: 'Customers', symbol: 'customers' },
    ],
  },
];

const paths: Record<string, string> = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  drinks:
    'M4 8h13v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z M17 9h2a3 3 0 0 1 0 6h-2 M7 3v2 M12 3v2',
  site: 'M3 4h18v16H3z M3 9h18 M8 9v11 M6 6.5h.01 M9 6.5h.01',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 7h6 M9 11h6 M9 15h3',
  payments: 'M3 5h18v14H3z M3 10h18 M7 15h3',
  checks: 'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7z M8 12l3 3 5-6',
  customers:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-4-4 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
};

export function AdminIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] ?? paths.overview} />
    </svg>
  );
}

export function adminSection(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/';
  return adminGroups
    .flatMap((group) => group.items)
    .filter(
      (item) =>
        path === item.href ||
        (item.href !== '/admin' && path.startsWith(`${item.href}/`)),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
}

export default function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = adminSection(pathname ?? '/admin');
  return (
    <nav aria-label="Admin navigation" className="space-y-6">
      {adminGroups.map((group) => (
        <div key={group.label}>
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-cafe-muted">
            {group.label}
          </p>
          <ul className="space-y-1">
            {group.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active?.href === item.href ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${active?.href === item.href ? 'bg-cafe-soft text-cafe-espresso' : 'text-cafe-muted hover:text-cafe-espresso'}`}
                >
                  <AdminIcon name={item.symbol} />
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
