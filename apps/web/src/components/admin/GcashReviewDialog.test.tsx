import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AdminPayment } from '@caffeinawa/types';

import GcashReviewDialog from './GcashReviewDialog';

const mocks = vi.hoisted(() => ({ review: vi.fn() }));
vi.mock('@/lib/api/admin-payments', () => ({
  reviewGcashPayment: mocks.review,
}));

const payment: AdminPayment = {
  id: 'payment-1',
  orderId: '3f9a12bc-7d4e-4c1a-9b2f-0a1b2c3d4e5f',
  provider: 'gcash',
  amount: 120,
  currency: 'PHP',
  status: 'pending',
  createdAt: '2026-12-25T02:00:00.000Z',
  updatedAt: '2026-12-25T02:00:00.000Z',
  gcash: {
    state: 'checking',
    reference: '1234567890123',
    submittedAt: '2026-12-25T02:05:00.000Z',
  },
  order: {
    customer: { id: 'customer-1', name: 'Ana Cruz', email: 'ana@example.test' },
    items: [],
  },
};
const onReviewed = vi.fn();
const view = (value = payment) =>
  render(
    <GcashReviewDialog
      payment={value}
      accessToken="admin-token"
      onClose={vi.fn()}
      onReviewed={onReviewed}
    />,
  );

beforeEach(() => {
  onReviewed.mockReset().mockResolvedValue(undefined);
  mocks.review.mockReset().mockResolvedValue(payment);
});

describe('GcashReviewDialog', () => {
  it.each([
    ['Payment received', 'confirm', /order is confirmed/],
    ['Not found', 'reject', /send another reference number/],
  ])('%s reviews the number on screen', async (name, action, message) => {
    view();
    expect(screen.getByText('₱120.00')).toBeInTheDocument();
    expect(screen.getByText('1234567890123')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name }));
    expect(mocks.review).toHaveBeenCalledExactlyOnceWith(
      'admin-token',
      'payment-1',
      action,
      '1234567890123',
    );
    expect(onReviewed).toHaveBeenCalledWith(expect.stringMatching(message));
  });

  it('needs a reference number to record an unreported payment', async () => {
    const user = userEvent.setup();
    view({ ...payment, gcash: { state: 'awaiting_payment' } });
    expect(
      screen.queryByRole('button', { name: 'Not found' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Payment received' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(mocks.review).not.toHaveBeenCalled();
    await user.type(
      screen.getByRole('textbox', { name: 'Reference number' }),
      '9876 543 210123',
    );
    await user.click(screen.getByRole('button', { name: 'Payment received' }));
    expect(mocks.review).toHaveBeenCalledWith(
      'admin-token',
      'payment-1',
      'confirm',
      '9876543210123',
    );
  });

  it('stays open with the reason when the payment changed', async () => {
    mocks.review.mockRejectedValue(new Error('This payment changed.'));
    view();
    await userEvent.click(
      screen.getByRole('button', { name: 'Payment received' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This payment changed.',
    );
    expect(onReviewed).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: 'Payment received' }),
    ).toBeEnabled();
  });
});
