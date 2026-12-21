import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Orders' };

export default function AdminOrdersLayout({
  children,
}: LayoutProps<'/admin/orders'>) {
  return children;
}
