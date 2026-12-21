import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Payment checks' };

export default function AdminPaymentChecksLayout({
  children,
}: LayoutProps<'/admin/payments/reconciliation'>) {
  return children;
}
