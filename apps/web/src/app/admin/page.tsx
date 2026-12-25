import Link from 'next/link';
import { AdminIcon } from '@/components/admin/AdminNav';
import GcashSettingsPanel from '@/features/store/GcashSettingsPanel';
import StoreOrderingPanel from '@/features/store/StoreOrderingPanel';

const areas = [
  {
    href: '/admin/coffees',
    title: 'Drinks',
    icon: 'drinks',
    description: 'Edit your menu, photos, sizes and available options.',
    action: 'Manage menu',
  },
  {
    href: '/admin/settings',
    title: 'Site details',
    icon: 'site',
    description: 'Update your homepage, contact details and social profiles.',
    action: 'Edit website',
  },
  {
    href: '/admin/orders',
    title: 'Orders',
    icon: 'orders',
    description: 'Review incoming orders and keep preparation moving.',
    action: 'Manage orders',
  },
  {
    href: '/admin/payments',
    title: 'Payments',
    icon: 'payments',
    description: 'Check GCash payments and confirm cash transactions.',
    action: 'View payments',
  },
  {
    href: '/admin/payments/reconciliation',
    title: 'Payment checks',
    icon: 'checks',
    description:
      'Review payments that need attention before marking them resolved.',
    action: 'Review payments',
  },
  {
    href: '/admin/customers',
    title: 'Customers',
    icon: 'customers',
    description: 'Find customer accounts and manage their details.',
    action: 'View customers',
  },
];

export default function AdminPage() {
  return (
    <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-cafe-muted">
          Workspace overview
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-cafe-espresso">
          Dashboard
        </h1>
        <p className="mt-3 max-w-2xl text-cafe-muted">
          Your menu, website and daily operations, in one place.
        </p>
        <StoreOrderingPanel />
        <GcashSettingsPanel />
        <section aria-labelledby="workspace-content-heading" className="mt-10">
          <h2
            id="workspace-content-heading"
            className="text-lg font-semibold text-cafe-espresso"
          >
            Manage your café
          </h2>
          <p className="mt-1 text-sm text-cafe-muted">
            Choose an area to get started.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {areas.map((area) => (
              <Link
                key={area.href}
                href={area.href}
                className="cafe-card flex flex-col rounded-xl border border-cafe-border bg-cafe-paper p-5"
              >
                <AdminIcon
                  name={area.icon}
                  className="mb-5 h-6 w-6 text-cafe-accent"
                />
                <h3 className="font-semibold text-cafe-espresso">
                  {area.title}
                </h3>
                <p className="mb-6 mt-2 flex-1 text-sm leading-6 text-cafe-muted">
                  {area.description}
                </p>
                <span className="flex items-center justify-between text-sm font-medium text-cafe-espresso">
                  {area.action}
                  <span aria-hidden="true">→</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
