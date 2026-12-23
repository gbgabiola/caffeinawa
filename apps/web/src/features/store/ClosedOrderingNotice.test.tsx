import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import ClosedOrderingNotice, {
  CLOSED_ORDERING_MESSAGE,
} from './ClosedOrderingNotice';

const getStoreOrdering = vi.hoisted(() => vi.fn());
vi.mock('./store.api', () => ({ getStoreOrdering }));

describe('ClosedOrderingNotice', () => {
  beforeEach(() => {
    getStoreOrdering.mockReset();
  });

  it('says when ordering is closed', async () => {
    getStoreOrdering.mockResolvedValue({ acceptingOrders: false });
    render(<ClosedOrderingNotice />);

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(await screen.findByText(CLOSED_ORDERING_MESSAGE)).toBeVisible();
    expect(getStoreOrdering).toHaveBeenCalledOnce();
  });

  it.each([
    ['ordering is open', () => Promise.resolve({ acceptingOrders: true })],
    ['the check fails', () => Promise.reject(new Error('Unavailable'))],
  ])('shows nothing when %s', async (_case, respond) => {
    getStoreOrdering.mockImplementation(respond);
    await act(async () => {
      render(<ClosedOrderingNotice />);
    });

    expect(getStoreOrdering).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
