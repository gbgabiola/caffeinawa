import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GcashPaymentDetails } from '@caffeinawa/types';

import GcashPayment from './GcashPayment';

const mocks = vi.hoisted(() => ({ get: vi.fn(), submit: vi.fn() }));
vi.mock('@/lib/api/gcash-payment', () => ({
  getGcashPayment: mocks.get,
  submitGcashReference: mocks.submit,
}));

const unpaid: GcashPaymentDetails = {
  state: 'awaiting_payment',
  amount: 120,
  expiresAt: '2026-12-25T07:45:00.000Z',
  account: {
    name: 'JU*N D.',
    number: '+639170000000',
    qrImage: 'data:image/png;base64,AAAA',
  },
};
const onSubmitted = vi.fn();
const view = () =>
  render(
    <GcashPayment
      orderId="order-1"
      accessToken="token"
      state="awaiting_payment"
      onSubmitted={onSubmitted}
    />,
  );

beforeEach(() => {
  onSubmitted.mockReset();
  mocks.get.mockReset().mockResolvedValue(unpaid);
  mocks.submit.mockReset();
});

describe('GcashPayment', () => {
  it('shows where to send the exact amount, and by when', async () => {
    view();
    expect(
      await screen.findByRole('heading', { name: /Send exactly ₱120\.00/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('0917 000 0000')).toBeInTheDocument();
    expect(screen.getByText('JU*N D.')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'GCash QR code for JU*N D.' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Save QR code' })).toHaveAttribute(
      'download',
    );
    expect(screen.getByText(/3:45\sPM/i)).toBeInTheDocument();
  });

  it('works with only a QR code', async () => {
    mocks.get.mockResolvedValue({
      ...unpaid,
      account: { ...unpaid.account!, number: '' },
    });
    view();
    expect(await screen.findByRole('img')).toBeInTheDocument();
    expect(screen.queryByText('GCash number')).not.toBeInTheDocument();
  });

  it('sends the reference number once and moves focus to the result', async () => {
    mocks.submit.mockResolvedValue({
      state: 'checking',
      amount: 120,
      reference: '1234567890123',
    });
    const user = userEvent.setup();
    view();
    await user.type(
      await screen.findByRole('textbox', { name: 'GCash reference number' }),
      '1234 567 890123',
    );
    await user.dblClick(screen.getByRole('button', { name: 'I’ve paid' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('1234567890123');
    expect(status).toHaveFocus();
    expect(mocks.submit).toHaveBeenCalledExactlyOnceWith(
      'token',
      'order-1',
      '1234567890123',
    );
    expect(onSubmitted).toHaveBeenCalledOnce();
  });

  it('explains an invalid or rejected number and keeps what was typed', async () => {
    mocks.submit.mockRejectedValue(
      new Error('That reference number was already sent for another order.'),
    );
    const user = userEvent.setup();
    view();
    const input = await screen.findByRole('textbox', {
      name: 'GCash reference number',
    });
    await user.click(screen.getByRole('button', { name: 'I’ve paid' }));
    expect(screen.getByRole('alert')).toHaveTextContent('usually 13 digits');
    expect(input).toHaveFocus();
    expect(mocks.submit).not.toHaveBeenCalled();

    await user.type(input, '1234567890123');
    await user.click(screen.getByRole('button', { name: 'I’ve paid' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already sent');
    expect(input).toHaveValue('1234567890123');
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it('never shows an account when the details cannot be loaded', async () => {
    mocks.get.mockRejectedValueOnce(new Error('Please try again.'));
    view();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please try again.',
    );
    expect(screen.queryByText('Account name')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.getByText('0917 000 0000')).toBeInTheDocument(),
    );
  });
});
