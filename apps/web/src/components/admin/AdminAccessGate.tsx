'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';

import AdminShell from '@/components/admin/AdminShell';
import { useAuth } from '@/components/auth/AuthProvider';
import QueryProvider from '@/components/providers/QueryProvider';

interface AdminAccessGateProps {
  children: React.ReactNode;
}

export default function AdminAccessGate({ children }: AdminAccessGateProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { customer, isLoading } = useAuth();
  const isAdmin = customer?.role === 'ADMIN';

  useEffect(() => {
    if (isLoading) return;
    if (!customer) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!isAdmin) router.replace('/');
  }, [customer, isAdmin, isLoading, pathname, router]);

  if (isLoading || !customer || !isAdmin) {
    return (
      <main className="flex flex-1 items-center justify-center px-6 py-16">
        <p className="text-sm text-cafe-muted">Checking admin access...</p>
      </main>
    );
  }

  return (
    <QueryProvider>
      <AdminShell>{children}</AdminShell>
    </QueryProvider>
  );
}
