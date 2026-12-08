import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminNav from './AdminNav';

const state = vi.hoisted(() => ({ path: '/admin/' }));
vi.mock('next/navigation', () => ({ usePathname: () => state.path }));

describe('Admin navigation', () => {
  it.each([
    ['/admin/', 'Dashboard'],
    ['/admin/coffees/', 'Drinks'],
    ['/admin/payments/', 'Payments'],
    ['/admin/payments/reconciliation/', 'Payment checks'],
  ])('marks only the current section for %s', (path, label) => {
    state.path = path;
    render(<AdminNav />);
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent(label);
  });
});
