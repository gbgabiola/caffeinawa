import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Drinks' };

export default function AdminDrinksLayout({
  children,
}: LayoutProps<'/admin/coffees'>) {
  return children;
}
