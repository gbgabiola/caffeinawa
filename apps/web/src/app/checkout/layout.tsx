import type { Metadata } from 'next';

// Pass the site suffix down to the success and cancelled pages.
export const metadata: Metadata = {
  title: { default: 'Checkout', template: '%s | Caffeinawa' },
};

export default function CheckoutLayout({ children }: LayoutProps<'/checkout'>) {
  return children;
}
