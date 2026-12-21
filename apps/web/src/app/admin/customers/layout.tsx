import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Customers' };

export default function AdminCustomersLayout({
  children,
}: LayoutProps<'/admin/customers'>) {
  return children;
}
