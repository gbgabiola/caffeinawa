import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Order status' };

export default function OrderStatusLayout({
  children,
}: LayoutProps<'/checkout/success'>) {
  return children;
}
