import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Checkout cancelled' };

export default function CheckoutCancelledLayout({
  children,
}: LayoutProps<'/checkout/cancelled'>) {
  return children;
}
