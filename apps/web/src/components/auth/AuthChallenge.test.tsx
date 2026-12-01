import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthChallenge from './AuthChallenge';

vi.mock('next/script', () => ({
  default: ({ onReady, onError }: { onReady: () => void; onError: () => void }) => (
    <>
      <button onClick={onReady}>Load security script</button>
      <button onClick={onError}>Fail security script</button>
    </>
  ),
}));
const fetchMock = vi.fn<typeof fetch>();
const widgetRender = vi.fn<NonNullable<Window['turnstile']>['render']>();
const remove = vi.fn();
const changed = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  widgetRender.mockReset();
  changed.mockReset();
  remove.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  window.turnstile = { render: widgetRender, remove };
  widgetRender.mockReturnValue('widget-1');
});
afterEach(() => {
  delete window.turnstile;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function mountWidget() {
  fetchMock.mockResolvedValueOnce(Response.json({ enabled: true, siteKey: 'public-key' }));
  const view = render(<AuthChallenge action="register" onChange={changed} />);
  await userEvent.click(await screen.findByRole('button', { name: 'Load security script' }));
  await waitFor(() => expect(widgetRender).toHaveBeenCalledOnce());
  return { ...view, callbacks: widgetRender.mock.calls[0]![1] };
}

describe('AuthChallenge', () => {
  it('waits for API configuration and never invents a bypass on failure', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network'));
    render(<AuthChallenge action="login" onChange={changed} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
    expect(changed).not.toHaveBeenCalledWith({ ready: true });
    fetchMock.mockResolvedValueOnce(Response.json({ enabled: false, siteKey: null }));
    await userEvent.click(screen.getByRole('button', { name: 'Retry security check' }));
    await waitFor(() => expect(changed).toHaveBeenLastCalledWith({ ready: true }));
    expect(widgetRender).not.toHaveBeenCalled();
  });
  it('uses the configured key and action, then expires the successful token', async () => {
    const { callbacks } = await mountWidget();
    expect(callbacks).toMatchObject({ sitekey: 'public-key', action: 'register', size: 'compact', theme: 'auto' });
    expect(changed).not.toHaveBeenCalled();
    act(() => callbacks.callback('one-use-token'));
    expect(changed).toHaveBeenLastCalledWith({ ready: true, token: 'one-use-token' });
    act(() => callbacks['expired-callback']());
    expect(changed).toHaveBeenLastCalledWith({ ready: false });
    expect(screen.getByRole('alert')).toHaveTextContent('expired');
  });
  it('fails closed for script and provider errors', async () => {
    const { callbacks } = await mountWidget();
    act(() => callbacks['error-callback']());
    expect(changed).toHaveBeenLastCalledWith({ ready: false });
    await userEvent.click(screen.getByRole('button', { name: 'Fail security script' }));
    expect(screen.getByRole('alert')).toHaveTextContent('unavailable');
  });
  it('offers a retry when the third-party script never loads', async () => {
    vi.useFakeTimers();
    delete window.turnstile;
    fetchMock.mockResolvedValueOnce(Response.json({ enabled: true, siteKey: 'public-key' }));
    await act(async () => {
      render(<AuthChallenge action="login" onChange={changed} />);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(screen.getByRole('alert')).toHaveTextContent('unavailable');
    expect(changed).toHaveBeenLastCalledWith({ ready: false });
  });
  it('removes the widget and ignores late callbacks after unmount', async () => {
    const { callbacks, unmount } = await mountWidget();
    unmount();
    expect(remove).toHaveBeenCalledWith('widget-1');
    const count = changed.mock.calls.length;
    act(() => callbacks.callback('stale-token'));
    expect(changed).toHaveBeenCalledTimes(count);
  });
});
