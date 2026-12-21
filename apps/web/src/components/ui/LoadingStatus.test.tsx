import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import LoadingStatus, {
  SLOW_LOADING_DELAY_MS,
  SLOW_LOADING_MESSAGE,
} from './LoadingStatus';

describe('LoadingStatus', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('explains a slow first load after a short wait', () => {
    render(<LoadingStatus>Brewing up the menu...</LoadingStatus>);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Brewing up the menu...');
    expect(status).not.toHaveTextContent(SLOW_LOADING_MESSAGE);

    act(() => vi.advanceTimersByTime(SLOW_LOADING_DELAY_MS - 1));
    expect(status).not.toHaveTextContent(SLOW_LOADING_MESSAGE);

    act(() => vi.advanceTimersByTime(1));
    expect(status).toHaveTextContent(SLOW_LOADING_MESSAGE);
  });

  it('stops waiting once loading finishes', () => {
    const { unmount } = render(<LoadingStatus>Loading...</LoadingStatus>);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
