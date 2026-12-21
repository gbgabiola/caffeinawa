import type { Metadata } from 'next';

import AdminAccessGate from '@/components/admin/AdminAccessGate';

export const metadata: Metadata = {
  title: {
    absolute: 'Dashboard | Caffeinawa admin',
    template: '%s | Caffeinawa admin',
  },
};

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return <AdminAccessGate>{children}</AdminAccessGate>;
}
