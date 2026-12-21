import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Site details' };

export default function AdminSiteDetailsLayout({
  children,
}: LayoutProps<'/admin/settings'>) {
  return children;
}
