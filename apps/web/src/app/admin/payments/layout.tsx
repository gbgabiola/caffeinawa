import type { Metadata } from 'next';

// Pass the admin suffix down to the payment checks page.
export const metadata: Metadata = {
  title: { default: 'Payments', template: '%s | Caffeinawa admin' },
};

export default function AdminPaymentsLayout({
  children,
}: LayoutProps<'/admin/payments'>) {
  return children;
}
