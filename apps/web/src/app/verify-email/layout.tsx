import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Verify your email' };

export default function VerifyEmailLayout({
  children,
}: LayoutProps<'/verify-email'>) {
  return children;
}
